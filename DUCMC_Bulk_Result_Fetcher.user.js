// ==UserScript==
// @name         DUCMC Bulk Result Fetcher 📋
// @namespace    https://ducmc.du.ac.bd/
// @version      1.0
// @description  Automates bulk retrieval of academic results for 36 students on the DUCMC portal. Auto-fills form fields, loads the exam dropdown, submits, and provides a floating "Next Student" control panel. State persists across page reloads via localStorage.
// @author       Md Ishtiak Ahmed Sajib
// @match        https://ducmc.du.ac.bd/result.php
// @match        http://ducmc.du.ac.bd/result.php
// @icon         https://ducmc.du.ac.bd/assets/images/ducmc.ico
// @updateURL    https://raw.githubusercontent.com/md-ishtiak-ahmed-sajib/DUCMC-Bulk-Result-Fetcher-/main/DUCMC_Bulk_Result_Fetcher.user.js
// @downloadURL  https://raw.githubusercontent.com/md-ishtiak-ahmed-sajib/DUCMC-Bulk-Result-Fetcher-/main/DUCMC_Bulk_Result_Fetcher.user.js
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // ═══════════════════════════════════════════════════════════════
    //  REGISTRATION NUMBERS — 36 students
    // ═══════════════════════════════════════════════════════════════
    const REG_NUMBERS = [
        '2022754675', '2022054654', '2022854656', '2022754657',
        '2022654658', '2022354660', '2022254661', '2022154662',
        '2022954664', '2022854665', '2022754666', '2022654667',
        '2022454669', '2022254670', '2022154671', '2022054672',
        '2022954673', '2022854674', '2022654676', '2022554677',
        '2022454678', '2022054681', '2022754684', '2022654685',
        '2022554686', '2022454687', '2022254689', '2022954691',
        '2022854692', '2022754693', '2022654694', '2022554695',
        '2022354697', '2022154699', '2022854700', '2022454704',
    ];

    // ═══════════════════════════════════════════════════════════════
    //  STATIC FORM VALUES (Just type the text, the script will find the correct IDs)
    // ═══════════════════════════════════════════════════════════════
    const PROGRAM_MATCH_TEXT = 'B.Sc. in Civil Engineering';
    const SESSION_MATCH_TEXT = '2022-2023';
    const EXAM_MATCH_TEXT = 'B.Sc. in Civil Engineering 2nd year 2nd Semester Examination of 2024';

    // AJAX endpoint used by the portal for both exam-dropdown and result
    const AJAX_ENDPOINT = 'ajax/get_program_by_exam.php';

    // ═══════════════════════════════════════════════════════════════
    //  STATE MANAGEMENT (localStorage)
    // ═══════════════════════════════════════════════════════════════
    const LS_PREFIX = 'ducmc_bulk_';

    function getIndex() { return parseInt(localStorage.getItem(LS_PREFIX + 'idx') || '0', 10); }
    function setIndex(i) { localStorage.setItem(LS_PREFIX + 'idx', i.toString()); }
    function isPaused() { return localStorage.getItem(LS_PREFIX + 'paused') === '1'; }
    function setPaused(v) { localStorage.setItem(LS_PREFIX + 'paused', v ? '1' : '0'); }

    // ═══════════════════════════════════════════════════════════════
    //  ANTI-LOOP GUARD
    //  Prevents re-submission within the same page session.
    // ═══════════════════════════════════════════════════════════════
    let hasSubmittedThisSession = false;
    let resultDetected = false;

    // ═══════════════════════════════════════════════════════════════
    //  UTILITY HELPERS
    // ═══════════════════════════════════════════════════════════════
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    /** Poll until #exam_id has >1 option (i.e. AJAX populated it). */
    function waitForExamOptions(timeoutMs = 12000) {
        return new Promise((resolve, reject) => {
            const t0 = Date.now();
            (function tick() {
                const sel = document.getElementById('exam_id');
                if (sel && sel.options.length > 1) return resolve(sel);
                if (Date.now() - t0 > timeoutMs) return reject(new Error('Exam dropdown did not populate in time.'));
                setTimeout(tick, 400);
            })();
        });
    }

    function selectOptionByText(selectEl, target) {
        const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
        const nt = norm(target);

        // 1) Exact match
        for (const opt of selectEl.options) {
            if (norm(opt.text) === nt) { selectEl.value = opt.value; return opt.value; }
        }
        // 2) Contains match
        for (const opt of selectEl.options) {
            const no = norm(opt.text);
            if (no.includes(nt) || nt.includes(no)) { selectEl.value = opt.value; return opt.value; }
        }
        // 3) Fuzzy word match
        const words = nt.split(' ').filter(w => w.length > 2);
        for (const opt of selectEl.options) {
            const no = norm(opt.text);
            const matchCount = words.filter(w => no.includes(w)).length;
            // If it matches at least 80% of the significant words
            if (words.length > 0 && (matchCount / words.length) >= 0.8) {
                selectEl.value = opt.value; return opt.value;
            }
        }
        return null;
    }

    // ═══════════════════════════════════════════════════════════════
    //  FLOATING CONTROL PANEL  (hidden in @media print)
    // ═══════════════════════════════════════════════════════════════
    function createPanel(idx) {
        const total = REG_NUMBERS.length;
        const regNo = idx < total ? REG_NUMBERS[idx] : '—';
        const pct = Math.min(Math.round((idx / total) * 100), 100);
        const isDone = idx >= total;
        const paused = isPaused();

        const panel = document.createElement('div');
        panel.id = 'ducmc-bulk-panel';

        // ── Styles ──────────────────────────────────────────────
        const css = document.createElement('style');
        css.textContent = `
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

            #ducmc-bulk-panel {
                position: fixed;
                bottom: 20px;
                right: 20px;
                z-index: 999999;
                width: 310px;
                background: rgba(20, 10, 50, 0.92);
                backdrop-filter: blur(16px);
                -webkit-backdrop-filter: blur(16px);
                border: 1px solid rgba(255,255,255,0.12);
                border-radius: 14px;
                color: #fff;
                font-family: 'Inter', -apple-system, sans-serif;
                box-shadow: 0 8px 32px rgba(0,0,0,0.45);
                overflow: hidden;
                transition: opacity 0.3s;
            }

            #ducmc-bulk-panel * { box-sizing: border-box; margin: 0; padding: 0; }

            .dbp-header {
                background: linear-gradient(135deg, #2F1B72, #4a2d9e);
                padding: 12px 16px;
                display: flex;
                align-items: center;
                justify-content: space-between;
            }
            .dbp-header-title {
                font-size: 13px;
                font-weight: 700;
                letter-spacing: 0.4px;
            }
            .dbp-header-badge {
                background: rgba(255,255,255,0.15);
                padding: 2px 10px;
                border-radius: 20px;
                font-size: 11px;
                font-weight: 600;
            }

            .dbp-body { padding: 14px 16px; }

            .dbp-info {
                display: flex;
                justify-content: space-between;
                margin-bottom: 10px;
                font-size: 12px;
            }
            .dbp-info-label { color: rgba(255,255,255,0.5); font-weight: 500; }
            .dbp-info-value { font-weight: 700; color: #e8c547; font-size: 13px; letter-spacing: 0.5px; }

            .dbp-progress-track {
                width: 100%;
                height: 6px;
                background: rgba(255,255,255,0.1);
                border-radius: 3px;
                overflow: hidden;
                margin-bottom: 6px;
            }
            .dbp-progress-fill {
                height: 100%;
                border-radius: 3px;
                background: linear-gradient(90deg, #e8c547, #f0a030);
                transition: width 0.5s ease;
            }
            .dbp-progress-text {
                font-size: 10px;
                color: rgba(255,255,255,0.4);
                text-align: right;
                margin-bottom: 12px;
            }

            .dbp-status {
                display: flex;
                align-items: center;
                gap: 8px;
                margin-bottom: 14px;
                font-size: 12px;
                font-weight: 500;
            }
            .dbp-status-dot {
                width: 8px; height: 8px;
                border-radius: 50%;
                flex-shrink: 0;
            }
            .dbp-status-dot.loading {
                background: #f0a030;
                animation: dbp-pulse 1.2s ease-in-out infinite;
            }
            .dbp-status-dot.ready  { background: #28a745; }
            .dbp-status-dot.done   { background: #28a745; }
            .dbp-status-dot.paused { background: #6c757d; }
            .dbp-status-dot.error  { background: #dc3545; }

            @keyframes dbp-pulse {
                0%, 100% { opacity: 1; transform: scale(1); }
                50%      { opacity: 0.4; transform: scale(0.7); }
            }

            .dbp-actions {
                display: flex;
                gap: 8px;
                flex-wrap: wrap;
            }

            .dbp-btn {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 7px 14px;
                border: none;
                border-radius: 8px;
                font-family: 'Inter', sans-serif;
                font-size: 12px;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.2s;
                color: #fff;
                outline: none;
            }
            .dbp-btn:hover { transform: translateY(-1px); }
            .dbp-btn:active { transform: translateY(0); }

            .dbp-btn-next {
                background: linear-gradient(135deg, #28a745, #20c997);
                flex: 1;
            }
            .dbp-btn-next:hover { box-shadow: 0 4px 14px rgba(40,167,69,0.4); }
            .dbp-btn-next:disabled {
                background: #555;
                cursor: not-allowed;
                transform: none !important;
                box-shadow: none !important;
            }

            .dbp-btn-pause {
                background: rgba(255,255,255,0.1);
                border: 1px solid rgba(255,255,255,0.2);
            }
            .dbp-btn-pause:hover { background: rgba(255,255,255,0.18); }

            .dbp-btn-reset {
                background: rgba(255,255,255,0.06);
                border: 1px solid rgba(255,255,255,0.1);
                font-size: 11px;
                padding: 5px 10px;
            }
            .dbp-btn-reset:hover { background: rgba(255,255,255,0.12); }

            .dbp-btn-resubmit {
                background: linear-gradient(135deg, #2F1B72, #4a2d9e);
                border: 1px solid rgba(255,255,255,0.2);
                flex: 1;
            }
            .dbp-btn-resubmit:hover { box-shadow: 0 4px 14px rgba(47,27,114,0.4); }

            .dbp-footer {
                border-top: 1px solid rgba(255,255,255,0.08);
                padding: 8px 16px;
                font-size: 10px;
                color: rgba(255,255,255,0.3);
                text-align: center;
            }

            @media print {
                #ducmc-bulk-panel { display: none !important; }
                /* Force to a single page to avoid blank or extra 2nd pages */
                html, body {
                    height: 100vh !important;
                    overflow: hidden !important;
                }
            }
        `;
        document.head.appendChild(css);

        // ── HTML ─────────────────────────────────────────────────
        panel.innerHTML = `
            <div class="dbp-header">
                <span class="dbp-header-title">📋 Bulk Result Fetcher</span>
                <span class="dbp-header-badge">${isDone ? '✅ Done' : `${idx + 1} / ${total}`}</span>
            </div>
            <div class="dbp-body">
                <div class="dbp-info">
                    <span class="dbp-info-label">Registration</span>
                    <span class="dbp-info-value">${regNo}</span>
                </div>
                <div class="dbp-progress-track">
                    <div class="dbp-progress-fill" style="width:${pct}%"></div>
                </div>
                <div class="dbp-progress-text">${pct}% complete (${idx} of ${total} fetched)</div>
                <div class="dbp-status" id="dbp-status">
                    <span class="dbp-status-dot ${isDone ? 'done' : paused ? 'paused' : 'loading'}" id="dbp-dot"></span>
                    <span id="dbp-status-text">${isDone ? 'All 36 results fetched!' : paused ? 'Paused — click Resume to continue' : 'Initializing…'}</span>
                </div>
                <div class="dbp-actions">
                    ${isDone ? `
                        <button class="dbp-btn dbp-btn-reset" id="dbp-reset-btn">↺ Reset to Student 1</button>
                    ` : `
                        <button class="dbp-btn dbp-btn-next" id="dbp-next-btn" disabled>▶ Next Student</button>
                        <button class="dbp-btn dbp-btn-pause" id="dbp-pause-btn">${paused ? '▶ Resume' : '⏸ Pause'}</button>
                    `}
                </div>
                ${!isDone ? `
                <div style="margin-top:8px;">
                    <button class="dbp-btn dbp-btn-reset" id="dbp-reset-btn" style="width:100%;justify-content:center;">↺ Reset</button>
                </div>
                ` : ''}
            </div>
            <div class="dbp-footer">Press <b>Ctrl + P</b> to save result as PDF before proceeding</div>
        `;

        document.body.appendChild(panel);

        // ── Event Listeners ─────────────────────────────────────
        const nextBtn = document.getElementById('dbp-next-btn');
        const pauseBtn = document.getElementById('dbp-pause-btn');
        const resetBtn = document.getElementById('dbp-reset-btn');

        if (nextBtn) {
            nextBtn.addEventListener('click', () => {
                const nextIdx = getIndex() + 1;
                setIndex(nextIdx);
                setPaused(false);
                window.location.reload();
            });
        }

        if (pauseBtn) {
            pauseBtn.addEventListener('click', () => {
                const nowPaused = !isPaused();
                setPaused(nowPaused);
                if (!nowPaused) {
                    // Resume → reload to trigger auto-fill
                    window.location.reload();
                } else {
                    // Pause → update button text
                    pauseBtn.textContent = '▶ Resume';
                    setStatus('paused', 'Paused — click Resume to continue');
                }
            });
        }

        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                if (confirm('Reset to Student 1? Current progress will be lost.')) {
                    setIndex(0);
                    setPaused(false);
                    window.location.reload();
                }
            });
        }

        return panel;
    }

    /** Update the status indicator and text in the floating panel. */
    function setStatus(type, text) {
        const dot = document.getElementById('dbp-dot');
        const txtEl = document.getElementById('dbp-status-text');
        if (dot) { dot.className = 'dbp-status-dot ' + type; }
        if (txtEl) { txtEl.textContent = text; }
    }

    /** Enable the "Next Student" button (called after result loads). */
    function enableNextButton() {
        const btn = document.getElementById('dbp-next-btn');
        if (btn) btn.disabled = false;
    }

    // ═══════════════════════════════════════════════════════════════
    //  FORM AUTOMATION
    // ═══════════════════════════════════════════════════════════════

    /**
     * Main automation sequence:
     * 1. Fill Registration No.
     * 2. Select Program → trigger exam dropdown AJAX
     * 3. Select Session
     * 4. Wait for exam dropdown → select Exam
     * 5. Click Submit (native button click — jQuery handler fires AJAX)
     * 6. Observe #exam_result for the response
     */
    async function autoFillAndSubmit(idx) {
        const regNo = REG_NUMBERS[idx];

        // Guard: don't submit twice in the same page session
        if (hasSubmittedThisSession) return;

        // ── 1. Verify the form exists ───────────────────────────
        const form = document.getElementById('exam_result_form');
        if (!form) {
            setStatus('error', 'Form not found on page.');
            return;
        }

        setStatus('loading', `Filling form for ${regNo}…`);
        await sleep(400);   // small delay for visual feedback

        // ── 2. Fill Registration Number ─────────────────────────
        const regInput = document.getElementById('reg_no');
        if (!regInput) { setStatus('error', '#reg_no input not found.'); return; }
        regInput.value = regNo;
        // Remove any prior validation error class
        regInput.classList.remove('is-invalid');

        // ── 3. Select Program ───────────────────────────────────
        const proSelect = document.getElementById('pro_id');
        if (!proSelect) { setStatus('error', '#pro_id select not found.'); return; }

        const proVal = selectOptionByText(proSelect, PROGRAM_MATCH_TEXT);
        if (!proVal) { setStatus('error', `Program not found: ${PROGRAM_MATCH_TEXT}`); enableNextButton(); return; }
        proSelect.classList.remove('is-invalid');

        setStatus('loading', 'Loading exam list…');

        // ── 4. Trigger exam-dropdown AJAX ───────────────────────
        // The portal's inline function programChangeByExam() reads
        // pro_id from the DOM and does $.ajax to populate #exam_id.
        // We replicate the same call with fetch for reliability.
        try {
            const resp = await fetch(
                `${AJAX_ENDPOINT}?program_id=${proVal}&pedata=99`
            );
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const examOptionsHTML = await resp.text();
            document.getElementById('exam_id').innerHTML = examOptionsHTML;
        } catch (err) {
            console.error('[Bulk Fetcher] Exam dropdown AJAX failed:', err);
            setStatus('error', 'Failed to load exam list. Retrying…');
            // Fallback: try calling the page's global function
            try {
                if (typeof window.programChangeByExam === 'function') {
                    window.programChangeByExam();
                }
            } catch (_) { /* ignore */ }
        }

        // ── 5. Select Session ───────────────────────────────────
        const sessSelect = document.getElementById('sess_id');
        if (!sessSelect) { setStatus('error', '#sess_id select not found.'); return; }

        const sessVal = selectOptionByText(sessSelect, SESSION_MATCH_TEXT);
        if (!sessVal) { setStatus('error', `Session not found: ${SESSION_MATCH_TEXT}`); enableNextButton(); return; }
        sessSelect.classList.remove('is-invalid');

        // ── 6. Wait for exam dropdown to populate ───────────────
        let examSelect;
        try {
            examSelect = await waitForExamOptions(12000);
        } catch (err) {
            setStatus('error', 'Exam dropdown did not load. Try reloading.');
            return;
        }

        // ── 7. Select the correct exam ──────────────────────────
        const matched = selectOptionByText(examSelect, EXAM_MATCH_TEXT);
        if (!matched) {
            setStatus('error', `Could not find exam matching: "${EXAM_MATCH_TEXT}"`);
            enableNextButton(); // let user skip
            return;
        }
        examSelect.classList.remove('is-invalid');

        setStatus('loading', 'Submitting…');
        await sleep(300);

        // ── 8. Start observing #exam_result BEFORE clicking ─────
        observeResult(regNo);

        // ── 9. Click the Submit button ──────────────────────────
        //    This triggers the jQuery submit handler in ducmc.js,
        //    which validates and fires the AJAX POST natively.
        const submitBtn = form.querySelector('button[type="submit"]');
        if (!submitBtn) { setStatus('error', 'Submit button not found.'); return; }

        hasSubmittedThisSession = true;
        submitBtn.click();

        console.log(`[Bulk Fetcher] ✅ Submitted for reg: ${regNo}`);
    }

    // ═══════════════════════════════════════════════════════════════
    //  RESULT DETECTION — MutationObserver on #exam_result
    // ═══════════════════════════════════════════════════════════════

    function observeResult(regNo) {
        const container = document.getElementById('exam_result');
        if (!container) return;

        const observer = new MutationObserver(() => {
            if (resultDetected) return;

            // The form gets replaced by the result HTML.
            // Detect result by checking that the form is gone.
            const formStillExists = document.getElementById('exam_result_form');
            if (formStillExists) return; // AJAX hasn't completed yet

            // Extra check: the result container should have meaningful content
            const text = container.textContent || '';
            if (text.length < 50) return; // too short, probably loading indicator

            resultDetected = true;
            observer.disconnect();

            console.log('[Bulk Fetcher] 🎉 Result loaded!');

            // Determine if result contains actual student data or an error
            const hasStudentData = (
                text.includes('College Name') ||
                text.includes("Student's Name") ||
                text.includes('Student Name') ||
                text.includes('GPA') ||
                text.includes('Registration')
            );

            if (hasStudentData) {
                // Change page title to set the default PDF filename
                document.title = regNo;
                setStatus('ready', '✅ Result loaded — auto-printing...');
                setTimeout(() => window.print(), 800); // Trigger print automatically

                // Automatically proceed to the next student after 4 seconds
                setTimeout(() => {
                    const nextBtn = document.getElementById('dbp-next-btn');
                    if (nextBtn && !isPaused()) {
                        nextBtn.click();
                    }
                }, 4000);
            } else {
                setStatus('error', '⚠ No result found for this registration.');
            }

            enableNextButton();
        });

        observer.observe(container, {
            childList: true,
            subtree: true,
            characterData: true,
        });

        // Safety timeout: if nothing happens in 20s, show error
        setTimeout(() => {
            if (!resultDetected) {
                setStatus('error', 'Result did not load. Try reloading.');
                enableNextButton();
            }
        }, 20000);
    }

    // ═══════════════════════════════════════════════════════════════
    //  MAIN ENTRY POINT
    // ═══════════════════════════════════════════════════════════════

    function main() {
        const idx = getIndex();
        const total = REG_NUMBERS.length;

        console.log(`[Bulk Fetcher] 🚀 Loaded — Student ${idx + 1} of ${total}`);

        // Create the floating control panel
        createPanel(idx);

        // If all students are done, nothing more to do
        if (idx >= total) {
            console.log('[Bulk Fetcher] 🏁 All students processed.');
            return;
        }

        // If paused, don't auto-submit
        if (isPaused()) {
            console.log('[Bulk Fetcher] ⏸ Paused. Click Resume to continue.');
            return;
        }

        // Run the automation
        autoFillAndSubmit(idx).catch((err) => {
            console.error('[Bulk Fetcher] Error:', err);
            setStatus('error', `Error: ${err.message}`);
            enableNextButton();
        });
    }

    // ── Kick off after a short delay to ensure the page's own
    //    scripts (jQuery, ducmc.js) are fully initialized. ────────
    setTimeout(main, 600);

})();
