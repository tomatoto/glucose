// Daily feeding schedule checklist, schedule management, and manual intake presets

let cachedScheduleData = null;
let cachedPresets = [];

/**
 * Initialize intake workflow controls (schedules + presets)
 */
function initializeIntakeWorkflow() {
    const scheduleDateInput = document.getElementById('schedule-date');
    if (!scheduleDateInput) {
        return;
    }

    if (!scheduleDateInput.value) {
        scheduleDateInput.value = getLocalDateString();
    }

    scheduleDateInput.addEventListener('change', loadFeedingSchedules);

    const toggleBtn = document.getElementById('toggle-schedule-manage-btn');
    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            const panel = document.getElementById('schedule-manage-panel');
            const isHidden = panel.style.display === 'none' || !panel.style.display;
            panel.style.display = isHidden ? 'block' : 'none';
            toggleBtn.textContent = isHidden ? 'Hide Schedule Settings' : '⚙️ Schedule Settings';
        });
    }

    const selectAllCb = document.getElementById('schedule-select-all');
    if (selectAllCb) {
        selectAllCb.addEventListener('change', () => {
            const checkboxes = document.querySelectorAll('#schedule-checklist-body .schedule-check');
            checkboxes.forEach(cb => { cb.checked = selectAllCb.checked; });
            updateBatchSubmitButton();
        });
    }

    const checklistBody = document.getElementById('schedule-checklist-body');
    if (checklistBody) {
        checklistBody.addEventListener('change', e => {
            if (e.target.matches('.schedule-check')) {
                updateBatchSubmitButton();
            }
        });
    }

    const scheduleForm = document.getElementById('schedule-form');
    if (scheduleForm) {
        scheduleForm.addEventListener('submit', handleScheduleFormSubmit);
    }

    const cancelEditBtn = document.getElementById('schedule-cancel-edit-btn');
    if (cancelEditBtn) {
        cancelEditBtn.addEventListener('click', resetScheduleForm);
    }

    const batchLogBtn = document.getElementById('batch-log-schedules-btn');
    if (batchLogBtn) {
        batchLogBtn.addEventListener('click', handleBatchLogSchedules);
    }

    const savePresetBtn = document.getElementById('save-intake-preset-btn');
    if (savePresetBtn) {
        savePresetBtn.addEventListener('click', handleSaveIntakePreset);
    }
}

function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Load both feeding schedules and intake presets when Intake tab opens
 */
async function loadIntakeWorkflow() {
    await Promise.all([
        loadFeedingSchedules(),
        loadIntakePresets(),
        loadScheduleNutritionOptions(),
    ]);
}

async function loadScheduleNutritionOptions() {
    const select = document.getElementById('schedule-nutrition-select');
    if (!select) return;
    await loadNutritionOptionsForSelect(select);
}

/**
 * Fetch and render daily feeding schedules + links for selected date
 */
async function loadFeedingSchedules() {
    const dateInput = document.getElementById('schedule-date');
    const checklistBody = document.getElementById('schedule-checklist-body');
    const manageBody = document.getElementById('schedule-manage-body');
    if (!dateInput || !checklistBody) return;

    const selectedDate = dateInput.value || getLocalDateString();
    dateInput.value = selectedDate;

    try {
        const tz = encodeURIComponent(getClientTz());
        const response = await fetch(`${API_BASE}/feeding-schedules?date=${selectedDate}&tz=${tz}`);
        if (!response.ok) {
            throw new Error('Failed to load feeding schedules');
        }
        const data = await response.json();
        cachedScheduleData = data;
        renderScheduleChecklist(data, checklistBody);
        if (manageBody) {
            renderScheduleManageList(data.schedules || [], manageBody);
        }
    } catch (err) {
        console.error('Error loading feeding schedules:', err);
        checklistBody.innerHTML = '<tr><td colspan="6">Failed to load schedules</td></tr>';
    }
}

function formatUtcToLocalTime(utcStr) {
    const d = utcDbToDate(utcStr);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
}

function findClosestUnlinkedIntake(timeOfDay, unlinkedIntakes) {
    if (!unlinkedIntakes || unlinkedIntakes.length === 0) return null;
    const [sh, sm] = timeOfDay.split(':').map(Number);
    const targetMinutes = sh * 60 + sm;
    let best = unlinkedIntakes[0];
    let bestDiff = Infinity;
    for (const item of unlinkedIntakes) {
        const d = utcDbToDate(item.timestamp);
        const diff = Math.abs(d.getHours() * 60 + d.getMinutes() - targetMinutes);
        if (diff < bestDiff) {
            bestDiff = diff;
            best = item;
        }
    }
    return best;
}

function renderScheduleChecklist(data, tbody) {
    tbody.innerHTML = '';
    const schedules = (data.schedules || []).filter(s => s.enabled);
    const unlinkedIntakes = data.unlinked_intakes || [];

    if (schedules.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-hint">No enabled schedules yet. Click "⚙️ Schedule Settings" to add your daily feeding times.</td></tr>';
        updateBatchSubmitButton();
        return;
    }

    schedules.forEach(s => {
        const row = document.createElement('tr');
        const link = s.link;

        if (link) {
            const localTime = formatUtcToLocalTime(link.timestamp);
            row.className = 'schedule-row-logged';
            row.innerHTML = `
                <td><input type="checkbox" disabled></td>
                <td>${escapeHtml(s.label || '-')}</td>
                <td>${escapeHtml(s.time_of_day)}</td>
                <td>${escapeHtml(link.nutrition_name)} (${link.nutrition_amount}g)</td>
                <td><span class="status-badge status-logged">✓ Logged (${localTime}, ${link.nutrition_kcal.toFixed(1)} kcal)</span></td>
                <td class="schedule-actions">
                    <button type="button" class="edit-btn schedule-edit-intake-btn">Edit</button>
                    <button type="button" class="secondary-btn schedule-unbind-btn">Unlink</button>
                </td>
            `;
            row.querySelector('.schedule-edit-intake-btn').addEventListener('click', () => {
                editIntake(
                    link.intake_id,
                    link.timestamp,
                    link.nutrition_id,
                    link.nutrition_name,
                    link.nutrition_amount,
                );
            });
            row.querySelector('.schedule-unbind-btn').addEventListener('click', () => {
                unlinkFeedingSchedule(link.link_id);
            });
        } else {
            const closest = findClosestUnlinkedIntake(s.time_of_day, unlinkedIntakes);
            const bindOptions = unlinkedIntakes.map(u => {
                const localT = formatUtcToLocalTime(u.timestamp);
                const selected = closest && closest.id === u.id ? 'selected' : '';
                return `<option value="${u.id}" ${selected}>${localT} ${escapeHtml(u.nutrition_name)} (${u.nutrition_amount}g)</option>`;
            }).join('');

            const bindControl = unlinkedIntakes.length > 0
                ? `<div class="bind-existing-group">
                       <select class="bind-intake-select">${bindOptions}</select>
                       <button type="button" class="secondary-btn schedule-bind-btn">Bind</button>
                   </div>`
                : '<span class="status-badge status-pending">Pending</span>';

            row.innerHTML = `
                <td><input type="checkbox" class="schedule-check" data-schedule-id="${s.id}" data-nutrition-id="${s.nutrition_id}" checked></td>
                <td>${escapeHtml(s.label || '-')}</td>
                <td><input type="time" class="schedule-time-input" value="${escapeHtml(s.time_of_day)}"></td>
                <td>${escapeHtml(s.nutrition_name)} <input type="number" class="schedule-amount-input" value="${s.nutrition_amount}" min="0.1" step="0.1"> g</td>
                <td>${bindControl}</td>
                <td class="schedule-actions">-</td>
            `;

            const bindBtn = row.querySelector('.schedule-bind-btn');
            if (bindBtn) {
                bindBtn.addEventListener('click', () => {
                    const intakeId = parseInt(row.querySelector('.bind-intake-select').value, 10);
                    linkExistingIntakeToSchedule(data.date, s.id, intakeId);
                });
            }
        }
        tbody.appendChild(row);
    });
    updateBatchSubmitButton();
}

function updateBatchSubmitButton() {
    const btn = document.getElementById('batch-log-schedules-btn');
    const selectAllCb = document.getElementById('schedule-select-all');
    const allChecks = document.querySelectorAll('#schedule-checklist-body .schedule-check');
    const checkedCount = document.querySelectorAll('#schedule-checklist-body .schedule-check:checked').length;

    if (btn) {
        btn.textContent = `Submit Selected (${checkedCount})`;
        btn.disabled = checkedCount === 0;
    }
    if (selectAllCb) {
        selectAllCb.disabled = allChecks.length === 0;
        selectAllCb.checked = allChecks.length > 0 && checkedCount === allChecks.length;
    }
}

function renderScheduleManageList(schedules, tbody) {
    tbody.innerHTML = '';
    if (schedules.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6">No schedules configured</td></tr>';
        return;
    }

    schedules.forEach(s => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${escapeHtml(s.label || '-')}</td>
            <td>${escapeHtml(s.time_of_day)}</td>
            <td>${escapeHtml(s.nutrition_name)}</td>
            <td>${s.nutrition_amount} g</td>
            <td>${s.enabled ? 'Enabled' : 'Disabled'}</td>
            <td>
                <button type="button" class="edit-btn manage-edit-btn">Edit</button>
                <button type="button" class="secondary-btn manage-toggle-btn">${s.enabled ? 'Disable' : 'Enable'}</button>
                <button type="button" class="delete-btn manage-delete-btn">Delete</button>
            </td>
        `;
        row.querySelector('.manage-edit-btn').addEventListener('click', () => populateScheduleFormForEdit(s));
        row.querySelector('.manage-toggle-btn').addEventListener('click', () => toggleScheduleEnabled(s));
        row.querySelector('.manage-delete-btn').addEventListener('click', () => deleteFeedingSchedule(s.id));
        tbody.appendChild(row);
    });
    updateBatchSubmitButton();
}

function updateBatchSubmitButton() {
    const btn = document.getElementById('batch-log-schedules-btn');
    const selectAllCb = document.getElementById('schedule-select-all');
    const allChecks = document.querySelectorAll('#schedule-checklist-body .schedule-check');
    const checkedCount = document.querySelectorAll('#schedule-checklist-body .schedule-check:checked').length;

    if (btn) {
        btn.textContent = `Submit Selected (${checkedCount})`;
        btn.disabled = checkedCount === 0;
    }
    if (selectAllCb) {
        selectAllCb.disabled = allChecks.length === 0;
        selectAllCb.checked = allChecks.length > 0 && checkedCount === allChecks.length;
    }
}

function populateScheduleFormForEdit(schedule) {
    document.getElementById('schedule-edit-id').value = schedule.id;
    document.getElementById('schedule-label-input').value = schedule.label || '';
    document.getElementById('schedule-time-input').value = schedule.time_of_day;
    document.getElementById('schedule-nutrition-select').value = schedule.nutrition_id;
    document.getElementById('schedule-amount-input').value = schedule.nutrition_amount;
    document.getElementById('schedule-enabled-input').checked = schedule.enabled;
    document.getElementById('schedule-save-btn').textContent = 'Update Schedule';
    document.getElementById('schedule-cancel-edit-btn').style.display = 'inline-block';
}

function resetScheduleForm() {
    const form = document.getElementById('schedule-form');
    if (form) form.reset();
    document.getElementById('schedule-edit-id').value = '';
    document.getElementById('schedule-enabled-input').checked = true;
    document.getElementById('schedule-save-btn').textContent = 'Add Schedule';
    document.getElementById('schedule-cancel-edit-btn').style.display = 'none';
}

async function handleScheduleFormSubmit(e) {
    e.preventDefault();
    const editId = document.getElementById('schedule-edit-id').value;
    const payload = {
        label: document.getElementById('schedule-label-input').value.trim(),
        time_of_day: document.getElementById('schedule-time-input').value,
        nutrition_id: parseInt(document.getElementById('schedule-nutrition-select').value, 10),
        nutrition_amount: parseFloat(document.getElementById('schedule-amount-input').value),
        enabled: document.getElementById('schedule-enabled-input').checked,
    };

    const url = editId ? `${API_BASE}/feeding-schedules/${editId}` : `${API_BASE}/feeding-schedules`;
    const method = editId ? 'PUT' : 'POST';

    try {
        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const result = await response.json();
        if (!response.ok) {
            showMessage('schedule-message', false, result.error || 'Failed to save schedule');
            return;
        }
        resetScheduleForm();
        showMessage('schedule-message', true, editId ? 'Schedule updated!' : 'Schedule added!');
        await loadFeedingSchedules();
    } catch (err) {
        showMessage('schedule-message', false, `Network error: ${err.message}`);
    }
}

async function toggleScheduleEnabled(schedule) {
    try {
        const response = await fetch(`${API_BASE}/feeding-schedules/${schedule.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                label: schedule.label,
                time_of_day: schedule.time_of_day,
                nutrition_id: schedule.nutrition_id,
                nutrition_amount: schedule.nutrition_amount,
                enabled: !schedule.enabled,
            }),
        });
        if (response.ok) {
            await loadFeedingSchedules();
        }
    } catch (err) {
        showMessage('schedule-message', false, `Network error: ${err.message}`);
    }
}

async function deleteFeedingSchedule(scheduleId) {
    if (!confirm('Delete this feeding schedule? Existing intake records will be kept.')) return;
    try {
        const response = await fetch(`${API_BASE}/feeding-schedules/${scheduleId}`, { method: 'DELETE' });
        if (response.ok) {
            showMessage('schedule-message', true, 'Schedule deleted');
            await loadFeedingSchedules();
        } else {
            showMessage('schedule-message', false, 'Failed to delete schedule');
        }
    } catch (err) {
        showMessage('schedule-message', false, `Network error: ${err.message}`);
    }
}

async function handleBatchLogSchedules() {
    const tbody = document.getElementById('schedule-checklist-body');
    const dateInput = document.getElementById('schedule-date');
    const btn = document.getElementById('batch-log-schedules-btn');
    if (!tbody || !dateInput) return;

    const checkedBoxes = tbody.querySelectorAll('.schedule-check:checked');
    if (checkedBoxes.length === 0) {
        showMessage('schedule-message', false, 'No pending schedules selected.');
        return;
    }

    const items = [];
    checkedBoxes.forEach(cb => {
        const row = cb.closest('tr');
        items.push({
            schedule_id: parseInt(cb.dataset.scheduleId, 10),
            nutrition_id: parseInt(cb.dataset.nutritionId, 10),
            time_of_day: row.querySelector('.schedule-time-input').value,
            nutrition_amount: parseFloat(row.querySelector('.schedule-amount-input').value),
        });
    });

    setButtonLoading(btn, 'Logging...');
    try {
        const response = await fetch(`${API_BASE}/feeding-schedules/batch-log`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                date: dateInput.value,
                tz: getClientTz(),
                items,
            }),
        });
        const result = await response.json();
        resetButton(btn);
        if (response.ok) {
            showMessage('schedule-message', true, `Logged ${result.created} meal(s)${result.skipped ? ` (${result.skipped} skipped)` : ''}.`);
            await Promise.all([loadFeedingSchedules(), loadIntakeAudit()]);
        } else {
            showMessage('schedule-message', false, result.error || 'Batch log failed');
        }
    } catch (err) {
        resetButton(btn);
        showMessage('schedule-message', false, `Network error: ${err.message}`);
    }
}

async function linkExistingIntakeToSchedule(scheduleDate, scheduleId, intakeId) {
    try {
        const response = await fetch(`${API_BASE}/feeding-schedules/link`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                date: scheduleDate,
                schedule_id: scheduleId,
                intake_id: intakeId,
            }),
        });
        const result = await response.json();
        if (response.ok) {
            showMessage('schedule-message', true, 'Existing intake record bound to schedule.');
            await loadFeedingSchedules();
        } else {
            showMessage('schedule-message', false, result.error || 'Failed to bind record');
        }
    } catch (err) {
        showMessage('schedule-message', false, `Network error: ${err.message}`);
    }
}

async function unlinkFeedingSchedule(linkId) {
    try {
        const response = await fetch(`${API_BASE}/feeding-schedules/link/${linkId}`, { method: 'DELETE' });
        if (response.ok) {
            showMessage('schedule-message', true, 'Schedule unlinked (intake record kept).');
            await loadFeedingSchedules();
        } else {
            showMessage('schedule-message', false, 'Failed to unlink');
        }
    } catch (err) {
        showMessage('schedule-message', false, `Network error: ${err.message}`);
    }
}

// ============================================================================
// Manual Intake Presets
// ============================================================================

async function loadIntakePresets() {
    const bar = document.getElementById('intake-presets-bar');
    if (!bar) return;

    try {
        const response = await fetch(`${API_BASE}/intake-presets`);
        if (!response.ok) throw new Error('Failed to load presets');
        cachedPresets = await response.json();
        renderIntakePresets(cachedPresets, bar);
    } catch (err) {
        console.error('Error loading presets:', err);
    }
}

function renderIntakePresets(presets, bar) {
    bar.innerHTML = '';
    if (presets.length === 0) {
        bar.innerHTML = '<span class="empty-hint">No saved presets yet. Fill the form below and click "+ Save as Preset".</span>';
        return;
    }

    presets.forEach(preset => {
        const chip = document.createElement('div');
        chip.className = 'preset-chip';

        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'preset-apply-btn';
        const timeLabel = preset.default_time ? ` (${preset.default_time})` : '';
        applyBtn.textContent = `${preset.name}${timeLabel}`;
        applyBtn.addEventListener('click', () => applyIntakePreset(preset));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'preset-delete-btn';
        delBtn.title = 'Delete preset';
        delBtn.textContent = '×';
        delBtn.addEventListener('click', () => deleteIntakePreset(preset.id));

        chip.appendChild(applyBtn);
        chip.appendChild(delBtn);
        bar.appendChild(chip);
    });
}

async function applyIntakePreset(preset) {
    const nutritionItems = (preset.items || [])
        .filter(i => i.item_type === 'nutrition')
        .map(i => ({ nutrition_id: i.item_id, nutrition_amount: i.amount }));
    const supplementItems = (preset.items || [])
        .filter(i => i.item_type === 'supplement')
        .map(i => ({ supplement_id: i.item_id, supplement_amount: i.amount }));

    await populatePreviousNutritionItems(nutritionItems);
    await populatePreviousSupplementItems(supplementItems);

    if (preset.default_time) {
        const todayStr = getLocalDateString();
        document.getElementById('intake-timestamp').value = `${todayStr}T${preset.default_time}`;
    } else {
        resetToNow('intake-timestamp');
    }
    showMessage('intake-message', true, `Applied preset "${preset.name}"`);
}

async function handleSaveIntakePreset() {
    const nutritionSelects = document.querySelectorAll('#nutrition-items-container select[name="nutrition_id[]"]');
    const nutritionAmounts = document.querySelectorAll('#nutrition-items-container input[name="nutrition_amount[]"]');
    const supplementSelects = document.querySelectorAll('#supplement-items-container select[name="supplement_id[]"]');
    const supplementAmounts = document.querySelectorAll('#supplement-items-container input[name="supplement_amount[]"]');

    const items = [];
    nutritionSelects.forEach((sel, idx) => {
        const id = parseInt(sel.value, 10);
        const amt = parseFloat(nutritionAmounts[idx]?.value);
        if (id && amt > 0) {
            items.push({ item_type: 'nutrition', item_id: id, amount: amt });
        }
    });
    supplementSelects.forEach((sel, idx) => {
        const id = parseInt(sel.value, 10);
        const amt = parseFloat(supplementAmounts[idx]?.value);
        if (id && amt > 0) {
            items.push({ item_type: 'supplement', item_id: id, amount: amt });
        }
    });

    if (items.length === 0) {
        showMessage('intake-message', false, 'Please fill at least one nutrition or supplement item first.');
        return;
    }

    const name = prompt('Enter a name for this preset (e.g., ☀️ 人工早):');
    if (!name || !name.trim()) return;

    const defaultTime = prompt('Optional default time (HH:MM, leave blank to use current time):', '') || '';

    try {
        const response = await fetch(`${API_BASE}/intake-presets`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: name.trim(),
                default_time: defaultTime.trim(),
                items,
            }),
        });
        const result = await response.json();
        if (response.ok) {
            showMessage('intake-message', true, `Preset "${name.trim()}" saved!`);
            await loadIntakePresets();
        } else {
            showMessage('intake-message', false, result.error || 'Failed to save preset');
        }
    } catch (err) {
        showMessage('intake-message', false, `Network error: ${err.message}`);
    }
}

async function deleteIntakePreset(presetId) {
    if (!confirm('Delete this preset?')) return;
    try {
        const response = await fetch(`${API_BASE}/intake-presets/${presetId}`, { method: 'DELETE' });
        if (response.ok) {
            await loadIntakePresets();
        }
    } catch (err) {
        showMessage('intake-message', false, `Network error: ${err.message}`);
    }
}

