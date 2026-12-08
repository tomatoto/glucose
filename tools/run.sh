#!/bin/bash
#
# Simple script to run the server with authbind on port 443. You may need to
# configure authbind to allow the user to bind to port 443. For example, you can
# run the following command to allow the current user to bind to port 443:
# sudo touch /etc/authbind/byport/443
# sudo chown $USER /etc/authbind/byport/443
# sudo chmod 755 /etc/authbind/byport/443
# After running this script, the server will be accessible on port 443.
#
# Also make sure iptables does not block incoming traffic on port 443. You can check this with:
# sudo iptables -L -n | grep 443
# 
# OCI defaults to blocking all incoming traffic, so you may need to add a rule to allow traffic on port 443. For example:
# sudo iptables -A INPUT -p tcp --dport 443 -j ACCEPT
# Note that you may need to adjust the iptables rules based on your specific
# setup and security requirements. Always be cautious when modifying firewall
# rules to avoid exposing your server to unwanted traffic.
#
# Usage:
#   ./run.sh           Restart the server in background (stop old one if running)
#   ./run.sh stop      Stop the server
#   ./run.sh status    Show whether the server is running
#   ./run.sh fg        Run in foreground (for debugging)
#

# Work from the project root, whether this script is invoked as tools/run.sh,
# via a symlink, or as a copy placed in the project root.
cd "$(dirname "$(readlink -f "$0")")" || exit 1
[ -f server.py ] || cd .. || exit 1

PORT="${PORT:-443}"
PID_FILE="server.pid"
LOG_FILE="server.log"

PYTHON_BIN="python3"
if [ -d ".venv" ]; then
    PYTHON_BIN=".venv/bin/python3"
elif [ -d "venv" ]; then
    PYTHON_BIN="venv/bin/python3"
fi

find_pids() {
    # Prefer the PID file; fall back to matching server.py processes of this user.
    if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
        cat "$PID_FILE"
    fi
    pgrep -u "$(id -u)" -f "server.py" 2>/dev/null
}

stop_server() {
    local pids
    pids=$(find_pids | sort -u)
    if [ -z "$pids" ]; then
        echo "No running server found."
        rm -f "$PID_FILE"
        return 0
    fi
    echo "Stopping server (PID: $(echo $pids))..."
    kill $pids 2>/dev/null
    for _ in $(seq 1 10); do
        sleep 1
        pids=$(find_pids | sort -u)
        [ -z "$pids" ] && break
    done
    if [ -n "$pids" ]; then
        echo "Force killing: $(echo $pids)"
        kill -9 $pids 2>/dev/null
    fi
    rm -f "$PID_FILE"
}

start_server() {
    echo "Starting server with $PYTHON_BIN on port $PORT (log: $LOG_FILE)..."
    PORT="$PORT" nohup authbind --deep "$PYTHON_BIN" server.py >> "$LOG_FILE" 2>&1 &
    echo $! > "$PID_FILE"
    sleep 2
    if kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
        echo "Server started (PID: $(cat "$PID_FILE"))."
        tail -n 5 "$LOG_FILE"
    else
        echo "Server failed to start. Last log lines:"
        tail -n 20 "$LOG_FILE"
        rm -f "$PID_FILE"
        exit 1
    fi
}

case "${1:-restart}" in
    restart|start)
        stop_server
        start_server
        ;;
    stop)
        stop_server
        ;;
    status)
        pids=$(find_pids | sort -u)
        if [ -n "$pids" ]; then
            echo "Server running (PID: $(echo $pids))."
        else
            echo "Server not running."
        fi
        ;;
    fg)
        stop_server
        set -o xtrace
        PORT="$PORT" authbind --deep "$PYTHON_BIN" server.py
        ;;
    *)
        echo "Usage: $0 [restart|stop|status|fg]"
        exit 1
        ;;
esac
