document.addEventListener('DOMContentLoaded', () => {
    const yearEl = document.getElementById('yearNow');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    // ==========================================
    // 1. SIDEBAR MUNCUL & HIDE
    // ==========================================
    const sidebar = document.getElementById('appSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const toggleBtn = document.getElementById('sidebarToggle');
    const closeBtn = document.getElementById('sidebarClose');

    const openSidebar = () => {
        if (!sidebar || !backdrop) return;
        sidebar.classList.add('open');
        backdrop.classList.add('open');
        sidebar.setAttribute('aria-hidden', 'false');
        if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'true');
    };

    const closeSidebar = () => {
        if (!sidebar || !backdrop) return;
        sidebar.classList.remove('open');
        backdrop.classList.remove('open');
        sidebar.setAttribute('aria-hidden', 'true');
        if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
    };

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            sidebar && sidebar.classList.contains('open') ? closeSidebar() : openSidebar();
        });
    }
    if (closeBtn) closeBtn.addEventListener('click', closeSidebar);
    if (backdrop) backdrop.addEventListener('click', closeSidebar);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeSidebar();
    });

    // ==========================================
    // 2. HELPER PENYIMPANAN & FORWARD CHAINING
    // ==========================================
    const STORAGE_KEY = 'sr_gadget_riwayat_v1';
    const DATA = window.PAKAR_DATA;

    const getRiwayat = () => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        } catch {
            return [];
        }
    };

    const saveRiwayat = (list) => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    };

    const escapeHtml = (str) => String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const formatTanggal = (isoStr) => {
        const d = new Date(isoStr);
        return d.toLocaleString('id-ID', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    };

    const runForwardChaining = (faktaIds) => {
        const firedRules = [];
        const kandidatDekat = [];

        DATA.aturan.forEach(rule => {
            const cocok = rule.syarat.filter(id => faktaIds.includes(id));
            const kerusakan = DATA.kerusakan.find(k => k.id === rule.id_kerusakan);
            if (!kerusakan) return;

            if (cocok.length === rule.syarat.length) {
                firedRules.push({ rule, kerusakan });
            } else if (cocok.length > 0) {
                kandidatDekat.push({
                    ...kerusakan,
                    kode_aturan: rule.kode,
                    persentase: Math.round((cocok.length / rule.syarat.length) * 100)
                });
            }
        });

        // Conflict Resolution (Specificity): aturan lebih spesifik mengalahkan aturan umum yg menjadi subset-nya
        const filteredRules = firedRules.filter(itemA => {
            const sA = itemA.rule.syarat;
            return !firedRules.some(itemB => {
                if (itemA === itemB) return false;
                const sB = itemB.rule.syarat;
                return sB.length > sA.length && sA.every(id => sB.includes(id));
            });
        });

        const hasilMap = {};
        filteredRules.forEach(({ rule, kerusakan }) => {
            if (!hasilMap[kerusakan.id]) {
                hasilMap[kerusakan.id] = { ...kerusakan, rules: [rule.kode] };
            } else {
                hasilMap[kerusakan.id].rules.push(rule.kode);
            }
        });

        kandidatDekat.sort((a, b) => b.persentase - a.persentase);
        return {
            hasilCocok: Object.values(hasilMap),
            kandidatDekat
        };
    };

    const page = document.body.getAttribute('data-page');
    const params = new URLSearchParams(window.location.search);

    // ==========================================
    // 3. HALAMAN DIAGNOSA (+ MODE EDIT)
    // ==========================================
    if (page === 'diagnosa') {
        const listEl = document.getElementById('symptomList');
        const formEl = document.getElementById('formDiagnosa');
        const alertEl = document.getElementById('formAlert');
        const countEl = document.getElementById('countSelected');
        const searchEl = document.getElementById('searchGejala');
        const merekEl = document.getElementById('merek_hp');
        const tipeEl = document.getElementById('tipe_hp');
        const editIdEl = document.getElementById('editId');
        const btnResetOrCancel = document.getElementById('btnResetOrCancel');
        const btnSubmit = document.getElementById('btnSubmitDiagnosa');

        const editId = parseInt(params.get('edit') || '0', 10);
        let preSelected = [];

        if (editId > 0) {
            const riwayat = getRiwayat();
            const itemEdit = riwayat.find(r => r.id === editId);
            if (itemEdit) {
                editIdEl.value = String(editId);
                merekEl.value = itemEdit.merek_hp;
                tipeEl.value = itemEdit.tipe_hp;
                preSelected = itemEdit.gejala_ids || [];

                document.getElementById('diagnosaTitle').textContent = 'Edit Data & Gejala Diagnosa';
                document.getElementById('diagnosaSubtitle').textContent = 'Sesuaikan merek, tipe HP, atau centang gejala yang ingin diubah, lalu simpan kembali.';
                btnSubmit.textContent = 'Simpan & Diagnosa Ulang';
                btnResetOrCancel.textContent = 'Batal Edit';
                btnResetOrCancel.addEventListener('click', () => {
                    window.location.href = 'riwayat.html';
                });
            }
        }

        if (!editIdEl.value) {
            btnResetOrCancel.addEventListener('click', () => {
                document.querySelectorAll('.symptom-checkbox').forEach(cb => cb.checked = false);
                updateCountAndStyle();
            });
        }

        listEl.innerHTML = DATA.gejala.map(g => {
            const isChecked = preSelected.includes(g.id);
            return `
                <label class="symptom-item ${isChecked ? 'is-checked' : ''}">
                    <input type="checkbox" name="gejala" value="${g.id}" class="symptom-checkbox" ${isChecked ? 'checked' : ''}>
                    <span class="symptom-code">${escapeHtml(g.kode)}</span>
                    <span class="symptom-name">${escapeHtml(g.nama)}</span>
                </label>
            `;
        }).join('');

        const updateCountAndStyle = () => {
            const cbs = document.querySelectorAll('.symptom-checkbox');
            let count = 0;
            cbs.forEach(cb => {
                const parent = cb.closest('.symptom-item');
                if (cb.checked) count++;
                if (parent) parent.classList.toggle('is-checked', cb.checked);
            });
            countEl.textContent = String(count);
        };

        updateCountAndStyle();
        listEl.addEventListener('change', updateCountAndStyle);

        searchEl.addEventListener('input', (e) => {
            const kw = e.target.value.toLowerCase().trim();
            document.querySelectorAll('.symptom-item').forEach(item => {
                item.style.display = item.textContent.toLowerCase().includes(kw) ? 'flex' : 'none';
            });
        });

        formEl.addEventListener('submit', (e) => {
            e.preventDefault();
            alertEl.style.display = 'none';

            const merek = merekEl.value.trim();
            const tipe = tipeEl.value.trim();
            const selectedIds = Array.from(document.querySelectorAll('.symptom-checkbox:checked')).map(cb => parseInt(cb.value, 10));

            if (!merek || !tipe) {
                alertEl.innerHTML = 'Mohon isi kolom <strong>Merek HP</strong> dan <strong>Tipe HP</strong> terlebih dahulu.';
                alertEl.style.display = 'block';
                return;
            }
            if (selectedIds.length === 0) {
                alertEl.innerHTML = 'Silakan pilih minimal <strong>1 gejala</strong> sebelum menekan tombol Diagnosa.';
                alertEl.style.display = 'block';
                return;
            }

            const { hasilCocok } = runForwardChaining(selectedIds);
            const riwayat = getRiwayat();
            const currentEditId = parseInt(editIdEl.value || '0', 10);
            let targetId;

            if (currentEditId > 0) {
                const idx = riwayat.findIndex(r => r.id === currentEditId);
                if (idx !== -1) {
                    riwayat[idx] = {
                        ...riwayat[idx],
                        merek_hp: merek,
                        tipe_hp: tipe,
                        tanggal: new Date().toISOString(),
                        gejala_ids: selectedIds,
                        kerusakan_utama: hasilCocok.length > 0 ? { kode: hasilCocok[0].kode, nama: hasilCocok[0].nama } : null
                    };
                    targetId = currentEditId;
                }
            }

            if (!targetId) {
                const nextId = riwayat.length > 0 ? Math.max(...riwayat.map(r => r.id)) + 1 : 1;
                riwayat.unshift({
                    id: nextId,
                    merek_hp: merek,
                    tipe_hp: tipe,
                    tanggal: new Date().toISOString(),
                    gejala_ids: selectedIds,
                    kerusakan_utama: hasilCocok.length > 0 ? { kode: hasilCocok[0].kode, nama: hasilCocok[0].nama } : null
                });
                targetId = nextId;
            }

            saveRiwayat(riwayat);
            window.location.href = `hasil.html?id=${targetId}`;
        });
    }

    // ==========================================
    // 4. HALAMAN HASIL (STRUK / INVOICE)
    // ==========================================
    if (page === 'hasil') {
        const container = document.getElementById('hasilContainer');
        const id = parseInt(params.get('id') || '0', 10);
        const riwayat = getRiwayat();
        const konsultasi = riwayat.find(r => r.id === id);

        if (!konsultasi) {
            window.location.href = 'diagnosa.html';
            return;
        }

        const noInvoice = 'SR-' + String(konsultasi.id).padStart(4, '0');
        const faktaList = DATA.gejala.filter(g => konsultasi.gejala_ids.includes(g.id));
        const { hasilCocok, kandidatDekat } = runForwardChaining(konsultasi.gejala_ids);

        const gejalaRows = faktaList.map(f => `
            <li>
                <span class="item-code">${escapeHtml(f.kode)}</span>
                <span class="item-name">${escapeHtml(f.nama)}</span>
                <span class="item-check">&#10003;</span>
            </li>
        `).join('');

        const kesimpulanHtml = hasilCocok.length > 0
            ? hasilCocok.map(h => `
                <div class="invoice-diagnosis-row">
                    <div>
                        <span class="diag-code">${escapeHtml(h.kode)}</span>
                        <strong class="diag-name">${escapeHtml(h.nama)}</strong>
                    </div>
                    <span class="diag-rule">Rule ${escapeHtml(h.rules.join(', '))}</span>
                </div>
            `).join('')
            : `<div class="invoice-diagnosis-empty">Belum ada aturan yang terpenuhi 100% dari kombinasi gejala di atas.</div>`;

        let solusiHtml = '';
        if (hasilCocok.length > 0) {
            solusiHtml = `
                <section class="card solution-card">
                    <h2>Rekomendasi Solusi Penanganan</h2>
                    ${hasilCocok.map(h => `
                        <div class="solution-block">
                            <div class="solution-title">
                                <span class="diag-code">${escapeHtml(h.kode)}</span>
                                <strong>${escapeHtml(h.nama)}</strong>
                            </div>
                            <p class="solution-desc"><strong>Analisa:</strong> ${escapeHtml(h.deskripsi)}</p>
                            <div class="solution-action">
                                <strong>Saran Penanganan:</strong>
                                <p>${escapeHtml(h.solusi)}</p>
                            </div>
                        </div>
                    `).join('')}
                </section>
            `;
        } else if (kandidatDekat.length > 0) {
            solusiHtml = `
                <section class="card solution-card">
                    <h2>Kemungkinan Terdekat &amp; Rekomendasi</h2>
                    <p class="muted" style="margin-bottom:12px;">Gejala Anda paling mendekati beberapa kerusakan berikut:</p>
                    ${kandidatDekat.slice(0, 2).map(kd => `
                        <div class="solution-block">
                            <div class="solution-title">
                                <span class="diag-code">${escapeHtml(kd.kode)}</span>
                                <strong>${escapeHtml(kd.nama)}</strong>
                                <span class="match-pill">${kd.persentase}% cocok</span>
                            </div>
                            <p class="solution-desc">${escapeHtml(kd.solusi)}</p>
                        </div>
                    `).join('')}
                </section>
            `;
        }

        container.innerHTML = `
            <section class="invoice-box">
                <div class="invoice-header">
                    <div class="invoice-brand">
                        <span class="brand-logo"><span class="logo-s">S</span><span class="logo-r">R</span></span>
                        <div>
                            <h2>SR GADGET SERVICE</h2>
                            <p>Laporan Resmi Diagnosa Perangkat</p>
                        </div>
                    </div>
                    <div class="invoice-meta">
                        <div><span>No. Struk</span><strong>#${noInvoice}</strong></div>
                        <div><span>Tanggal</span><strong>${formatTanggal(konsultasi.tanggal)}</strong></div>
                    </div>
                </div>

                <div class="invoice-dashed"></div>

                <div class="invoice-device">
                    <div><span>Merek Perangkat</span><strong>${escapeHtml(konsultasi.merek_hp)}</strong></div>
                    <div><span>Tipe / Seri</span><strong>${escapeHtml(konsultasi.tipe_hp)}</strong></div>
                    <div><span>Metode</span><strong>Forward Chaining</strong></div>
                </div>

                <div class="invoice-dashed"></div>

                <div class="invoice-section">
                    <h3>Rincian Gejala Terpilih (${faktaList.length} item)</h3>
                    <ul class="receipt-items">${gejalaRows}</ul>
                </div>

                <div class="invoice-dashed"></div>

                <div class="invoice-total-box">
                    <div class="total-label">KESIMPULAN DIAGNOSA</div>
                    ${kesimpulanHtml}
                </div>

                <div class="invoice-footer-note">
                    * Hasil ini merupakan identifikasi awal sistem pakar dan tidak menggantikan pemeriksaan fisik teknisi.
                </div>
            </section>

            ${solusiHtml}

            <div class="form-actions no-print">
                <button type="button" onclick="window.print()" class="btn btn-outline">Cetak Struk</button>
                <a href="diagnosa.html?edit=${konsultasi.id}" class="btn btn-outline">Edit Pilihan</a>
                <a href="riwayat.html" class="btn btn-outline">Lihat Riwayat</a>
                <a href="diagnosa.html" class="btn btn-primary">Diagnosa Baru</a>
            </div>
        `;
    }

    // ==========================================
    // 5. HALAMAN RIWAYAT (+ EDIT & HAPUS)
    // ==========================================
    if (page === 'riwayat') {
        const container = document.getElementById('riwayatContainer');
        const btnHapusSemua = document.getElementById('btnHapusSemua');
        const alertEl = document.getElementById('riwayatAlert');

        const renderRiwayat = () => {
            const riwayat = getRiwayat();

            if (riwayat.length === 0) {
                btnHapusSemua.style.display = 'none';
                container.innerHTML = `
                    <div class="empty-state">
                        <p class="muted">Belum ada riwayat diagnosa yang tersimpan.</p>
                        <a href="diagnosa.html" class="btn btn-primary" style="margin-top:14px;">Mulai Diagnosa Pertama</a>
                    </div>
                `;
                return;
            }

            btnHapusSemua.style.display = 'inline-block';

            const rows = riwayat.map((r, idx) => {
                const kodeList = (r.gejala_ids || [])
                    .map(gid => (DATA.gejala.find(g => g.id === gid) || {}).kode)
                    .filter(Boolean)
                    .join(', ');

                const hasilCell = r.kerusakan_utama
                    ? `<span class="diag-code">${escapeHtml(r.kerusakan_utama.kode)}</span> <strong>${escapeHtml(r.kerusakan_utama.nama)}</strong>`
                    : `<span class="muted">Belum terpenuhi 100%</span>`;

                return `
                    <tr>
                        <td>${idx + 1}</td>
                        <td>${formatTanggal(r.tanggal)}</td>
                        <td>
                            <strong>${escapeHtml(r.merek_hp)}</strong><br>
                            <span class="muted small-text">${escapeHtml(r.tipe_hp)}</span>
                        </td>
                        <td><span class="code-list">${escapeHtml(kodeList)}</span></td>
                        <td>${hasilCell}</td>
                        <td>
                            <div class="action-group">
                                <a href="hasil.html?id=${r.id}" class="btn btn-sm btn-outline">Struk</a>
                                <a href="diagnosa.html?edit=${r.id}" class="btn btn-sm btn-copper-outline">Edit</a>
                                <button type="button" class="btn btn-sm btn-danger-outline btn-hapus-item" data-id="${r.id}">Hapus</button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');

            container.innerHTML = `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>No</th>
                                <th>Tanggal</th>
                                <th>Perangkat</th>
                                <th>Gejala</th>
                                <th>Hasil Diagnosa</th>
                                <th>Aksi</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
            `;

            document.querySelectorAll('.btn-hapus-item').forEach(btn => {
                btn.addEventListener('click', () => {
                    const id = parseInt(btn.getAttribute('data-id'), 10);
                    if (!confirm('Hapus riwayat diagnosa ini?')) return;
                    const updated = getRiwayat().filter(item => item.id !== id);
                    saveRiwayat(updated);
                    alertEl.style.display = 'block';
                    renderRiwayat();
                });
            });
        };

        btnHapusSemua.addEventListener('click', () => {
            if (!confirm('Hapus seluruh riwayat diagnosa pada browser ini?')) return;
            saveRiwayat([]);
            alertEl.style.display = 'block';
            renderRiwayat();
        });

        renderRiwayat();
    }
});
