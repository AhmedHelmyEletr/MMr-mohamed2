document.addEventListener('DOMContentLoaded', () => {
    // Check if user is logged in
    if (localStorage.getItem('isLoggedIn') !== 'true') {
        window.location.href = 'login.html';
        return;
    }

    // Apply saved theme settings
    const savedSettings = JSON.parse(localStorage.getItem('siteSettings')) || {};
    if (savedSettings.theme) {
        document.body.className = savedSettings.theme;
    }
    // Apply font settings from saved settings
    if (savedSettings.font) {
        document.documentElement.classList.forEach(className => {
            if (className.startsWith('font-')) {
                document.documentElement.classList.remove(className);
            }
        });
        document.documentElement.classList.add(`font-${savedSettings.font}`);
    }

    // Get grade from URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    const grade = urlParams.get('grade');

    if (!grade) {
        console.error('No grade parameter found in URL');
        return;
    }

    // Load defaulters data from Firestore
    let defaultersRef = window.db.collection('grades').doc(grade).collection('defaulters');

    // Load defaulters from Firestore
    async function loadDefaulters() {
        try {
            const snapshot = await defaultersRef.orderBy('studentNumber').get();
            const defaulters = [];
            snapshot.forEach(doc => {
                defaulters.push({ id: doc.id, ...doc.data() });
            });
            return defaulters;
        } catch (error) {
            console.error("Error loading defaulters:", error);
            // Fallback to localStorage
            return JSON.parse(localStorage.getItem(`defaulters-${grade}`)) || [];
        }
    }

    // Save defaulter to Firestore
    async function saveDefaulter(defaulter) {
        try {
            await defaultersRef.doc(defaulter.id).set(defaulter);
        } catch (error) {
            console.error("Error saving defaulter:", error);
            // Fallback to localStorage
            const defaulters = JSON.parse(localStorage.getItem(`defaulters-${grade}`)) || [];
            const existingIndex = defaulters.findIndex(d => d.id === defaulter.id);
            if (existingIndex !== -1) {
                defaulters[existingIndex] = defaulter;
            } else {
                defaulters.push(defaulter);
            }
            localStorage.setItem(`defaulters-${grade}`, JSON.stringify(defaulters));
        }
    }

    // Delete defaulter from Firestore
    async function deleteDefaulter(defaulterId) {
        try {
            await defaultersRef.doc(defaulterId).delete();
        } catch (error) {
            console.error("Error deleting defaulter:", error);
            // Fallback to localStorage
            const defaulters = JSON.parse(localStorage.getItem(`defaulters-${grade}`)) || [];
            const updatedDefaulters = defaulters.filter(d => d.id !== defaulterId);
            localStorage.setItem(`defaulters-${grade}`, JSON.stringify(updatedDefaulters));
        }
    }

    // Delete all defaulters from Firestore
    async function deleteAllDefaulters() {
        try {
            const snapshot = await defaultersRef.get();
            const deletePromises = [];
            snapshot.forEach(doc => {
                deletePromises.push(doc.ref.delete());
            });
            await Promise.all(deletePromises);
        } catch (error) {
            console.error("Error deleting all defaulters:", error);
            // Fallback to localStorage
            localStorage.removeItem(`defaulters-${grade}`);
        }
    }

    async function updateDefaultersTable() {
        const defaultersTableBody = document.getElementById('defaultersTableBody');
        const defaulters = await loadDefaulters();

        defaultersTableBody.innerHTML = defaulters.map((defaulter, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${defaulter.studentNumber}</td>
                <td class="student-name-cell" style="cursor: pointer;" title="عرض الاسم الكامل">${defaulter.name}</td>
                <td>
                    <div class="months-list">
                        ${defaulter.months.map(month => `
                            <span class="month-tag">${getMonthName(month)}</span>
                        `).join('')}
                    </div>
                </td>
                <td>
                    <button class="remove-defaulter" data-id="${defaulter.id}">
                        <i class="fas fa-trash"></i>
                        حذف
                    </button>
                </td>
            </tr>
        `).join('');

        // Add event listeners for student name click to show full name
        document.querySelectorAll('.student-name-cell').forEach(cell => {
            cell.addEventListener('click', () => {
                const studentName = cell.textContent.trim();
                if (studentName) {
                    if (typeof Swal !== 'undefined') {
                        Swal.fire({
                            title: 'الاسم الكامل للطالب',
                            text: studentName,
                            icon: 'info',
                            confirmButtonText: 'حسنًا'
                        });
                    } else {
                        alert(studentName);
                    }
                }
            });
        });

        // Add event listeners for remove buttons
        document.querySelectorAll('.remove-defaulter').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const defaulterId = e.target.closest('.remove-defaulter').dataset.id;
                if (confirm('هل أنت متأكد من حذف هذا الطالب؟')) {
                    await removeDefaulter(defaulterId);
                    await updateDefaultersTable();
                }
            });
        });
    }

    async function removeDefaulter(defaulterId) {
        await deleteDefaulter(defaulterId);

        showToast("تم حذف الطالب من قائمة الممتنعين", "#dc3545");
    }

    function getMonthName(month) {
        const months = {
            'august': 'أغسطس',  
            'september': 'سبتمبر',
            'october': 'أكتوبر',
            'november': 'نوفمبر',
            'december': 'ديسمبر',
            'january': 'يناير',
            'february': 'فبراير',
            'march': 'مارس',
            'april': 'أبريل',
            'may': 'مايو',
            'june': 'يونيو'
        };
        return months[month] || month;
    }

    // Add delete all defaulters functionality
    const deleteAllBtn = document.querySelector('.delete-all-defaulters');
    if (deleteAllBtn) {
        deleteAllBtn.addEventListener('click', async () => {
            if (confirm('هل أنت متأكد من حذف جميع الممتنعين؟')) {
                await deleteAllDefaulters();
                await updateDefaultersTable();
                showToast("تم حذف جميع الممتنعين", "#dc3545");
            }
        });
    }

    // Initialize table
    updateDefaultersTable();

    function showToast(message, backgroundColor) {
        Toastify({
            text: message,
            duration: 3000,
            gravity: "top",
            position: 'right',
            backgroundColor: backgroundColor
        }).showToast();
    }
});
