FROM node:22-alpine AS frontend-builder

WORKDIR /build

COPY . ./

# Production JS is generated inside the image, so Node and terser are not
# required on the host computer.
RUN apk add --no-cache python3 \
    && python3 build-js.py 0.11.5


FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . ./

# Replace the source development page and bundle with the assets made in the
# Node build stage.  DEBUG_STATIC=true in docker-compose still serves the
# editable development files for local testing.
COPY --from=frontend-builder /build/static/index.html ./static/index.html
COPY --from=frontend-builder /build/static/js/release/app.min.js ./static/js/release/app.min.js

EXPOSE 9999

CMD ["python", "server.py"]
