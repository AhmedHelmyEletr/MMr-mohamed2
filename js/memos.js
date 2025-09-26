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

    // Get parameters from URL
    const urlParams = new URLSearchParams(window.location.search);
    const grade = urlParams.get('grade');
    const term = urlParams.get('term');

    if (!grade || !term) {
        console.error('Grade or term parameter missing');
        return;
    }

    // Load students and memos data from Firestore
    let studentsRef = window.db.collection('grades').doc(grade).collection('students');
    let memosRef = window.db.collection('grades').doc(grade).collection('memos').doc(`term-${term}`).collection('statuses');
    let memoNotesRef = window.db.collection('grades').doc(grade).collection('memos').doc(`term-${term}`).collection('notes');

    // Load students from Firestore
    async function loadStudentsFromFirestore() {
        try {
            const snapshot = await studentsRef.orderBy('index').get();
            const students = [];
            snapshot.forEach(doc => {
                students.push({ id: doc.id, ...doc.data() });
            });
            return students;
        } catch (error) {
            console.error("Error loading students:", error);
            // Fallback to localStorage
            return JSON.parse(localStorage.getItem(`students-${grade}`)) || [];
        }
    }

    // Load memos from Firestore
    async function loadMemosFromFirestore() {
        try {
            const snapshot = await memosRef.get();
            const memos = {};
            snapshot.forEach(doc => {
                const data = doc.data();
                memos[data.studentId] = data;
            });
            return memos;
        } catch (error) {
            console.error("Error loading memos:", error);
            // Fallback to localStorage
            return JSON.parse(localStorage.getItem(`memos-${grade}-${term}`)) || {};
        }
    }

    // Load memo notes from Firestore
    async function loadMemoNotesFromFirestore() {
        try {
            const snapshot = await memoNotesRef.get();
            const notes = {};
            snapshot.forEach(doc => {
                const data = doc.data();
                notes[data.studentId] = data;
            });
            return notes;
        } catch (error) {
            console.error("Error loading memo notes:", error);
            // Fallback to localStorage
            return JSON.parse(localStorage.getItem(`memo-notes-${grade}-${term}`)) || {};
        }
    }

    // Save memo status to Firestore
    async function saveMemoStatus(studentId, status) {
        try {
            await memosRef.doc(studentId.toString()).set({
                studentId: parseInt(studentId),
                status: status
            });
        } catch (error) {
            console.error("Error saving memo status:", error);
            // Fallback to localStorage
            const memos = JSON.parse(localStorage.getItem(`memos-${grade}-${term}`)) || {};
            memos[studentId] = { status: status };
            localStorage.setItem(`memos-${grade}-${term}`, JSON.stringify(memos));
        }
    }

    // Save memo note to Firestore
    async function saveMemoNote(studentId, noteData) {
        try {
            if (noteData) {
                await memoNotesRef.doc(studentId.toString()).set({
                    studentId: parseInt(studentId),
                    ...noteData
                });
            } else {
                // Delete note if noteData is null/undefined
                await memoNotesRef.doc(studentId.toString()).delete();
            }
        } catch (error) {
            console.error("Error saving memo note:", error);
            // Fallback to localStorage
            const notes = JSON.parse(localStorage.getItem(`memo-notes-${grade}-${term}`)) || {};
            if (noteData) {
                notes[studentId] = noteData;
            } else {
                delete notes[studentId];
            }
            localStorage.setItem(`memo-notes-${grade}-${term}`, JSON.stringify(notes));
        }
    }

    // Update page title based on term
    const termTitle = document.getElementById('termTitle');
    if (termTitle) {
        termTitle.textContent = `مذكرات الترم ${term === '1' ? 'الأول' : 'الثاني'}`;
    }

    // Load student data
    async function loadStudents() {
        const students = await loadStudentsFromFirestore();
        const memos = await loadMemosFromFirestore();
        const notes = await loadMemoNotesFromFirestore();
        return students.map((student, index) => ({
            id: index + 1,
            name: student.name,
            status: memos[index + 1]?.status || 'none',
            hasNote: !!notes[index + 1]
        })).filter(student => student.name);
    }

    async function getStudentNotes() {
        // Use a separate storage key for memo notes
        return await loadMemoNotesFromFirestore();
    }

    async function saveStudentNotes(notes) {
        // This function is now async and saves to Firestore
        for (const [studentId, noteData] of Object.entries(notes)) {
            await saveMemoNote(studentId, noteData);
        }
    }

    // Update table
    let originalUpdateTable;
    async function updateTable(students) {
        const tableBody = document.getElementById('memosTableBody');
        if (!tableBody) return;

        if (!students) {
            students = await loadStudents();
        }

        const notes = await getStudentNotes();

        tableBody.innerHTML = students
            .filter(student => student.name) // Filter out empty names
            .map(student => `
                <tr>
                    <td>
                        <span class="student-number">${student.id}</span>
                        <span class="note-dot ${notes[student.id]?.text ? 'has-note' : ''}"
                              data-id="${student.id}"
                              title="${notes[student.id]?.text ? 'آخر تحديث: ' + notes[student.id].date + ' - ' + notes[student.id].time : 'إضافة ملاحظة'}">
                            <i class="fas fa-circle"></i>
                        </span>
                    </td>
                    <td class="student-name-cell" style="cursor: pointer;" title="عرض الاسم الكامل">${student.name}</td>
                    <td>
                        <span class="memo-status status-${student.status}">
                            ${getStatusText(student.status)}
                        </span>
                    </td>
                    <td>
                        <div class="action-buttons">
                            <button class="action-btn edit-btn" data-id="${student.id}">
                                <i class="fas fa-edit"></i>
                                تغيير الحالة
                            </button>
                            <button class="action-btn delete-btn" data-id="${student.id}">
                                <i class="fas fa-trash"></i>
                                حذف
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('');

        // Add event listeners
        await addTableEventListeners();
        addNoteEventListeners();
    }

    function getStatusText(status) {
        const statusMap = {
            'none': 'لم يتم الدفع',
            'pending': 'قيد الانتظار',
            'received': 'تم الاستلام'
        };
        return statusMap[status] || 'لم يتم الدفع';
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

    async function addTableEventListeners() {
        // Edit status buttons
        document.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const studentId = btn.dataset.id;
                const memos = await loadMemosFromFirestore();
                const currentStatus = memos[studentId]?.status || 'none';

                // Define status progression
                const statusOrder = ['none', 'pending', 'received'];
                const nextStatusIndex = (statusOrder.indexOf(currentStatus) + 1) % statusOrder.length;
                const newStatus = statusOrder[nextStatusIndex];

                // Apply status change with animation
                const statusElement = btn.closest('tr').querySelector('.memo-status');
                statusElement.style.transform = 'scale(0.9)';

                setTimeout(async () => {
                    await saveMemoStatus(studentId, newStatus);

                    // Update only the status cell to preserve search results
                    const row = btn.closest('tr');
                    const statusCell = row.querySelector('.memo-status');
                    statusCell.className = `memo-status status-${newStatus}`;
                    statusCell.textContent = getStatusText(newStatus);
                    statusCell.style.transform = 'scale(1)';

                    // Show colored toast based on status
                    let toastBg;
                    switch(newStatus) {
                        case 'none':
                            toastBg = "#dc3545";
                            break;
                        case 'pending':
                            toastBg = "#ffc107";
                            break;
                        case 'received':
                            toastBg = "#28a745";
                            break;
                    }

                    showToast(`تم تغيير الحالة إلى ${getStatusText(newStatus)}`, toastBg);
                }, 200);
            });
        });

        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const studentId = btn.dataset.id;
                handleDeleteStudent(studentId);
            });
        });

        // Student name click handler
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
    }

    async function handleDeleteStudent(studentId) {
        if (confirm('هل أنت متأكد من حذف هذا الطالب؟')) {
            try {
                // Clear memos status from Firestore
                await memosRef.doc(studentId.toString()).delete();

                // Clear student note from Firestore
                await memoNotesRef.doc(studentId.toString()).delete();

                // Update all tables
                await updateTable();
                await updatePendingDeliveryTable();
                await updatePaymentRequiredTable();
                await updateReceivedTable();

                showToast("تم حذف الطالب بنجاح", "#dc3545");
            } catch (error) {
                console.error("Error deleting student:", error);
                // Fallback to localStorage
                const students = JSON.parse(localStorage.getItem(`students-${grade}`)) || [];
                const studentIndex = studentId - 1;

                if (students[studentIndex]) {
                    // Clear the student's name but keep the array position
                    students[studentIndex].name = '';
                    localStorage.setItem(`students-${grade}`, JSON.stringify(students));

                    // Clear memos status
                    const memos = JSON.parse(localStorage.getItem(`memos-${grade}-${term}`)) || {};
                    delete memos[studentId];
                    localStorage.setItem(`memos-${grade}-${term}`, JSON.stringify(memos));

                    // Clear student note
                    const notes = JSON.parse(localStorage.getItem(`memo-notes-${grade}-${term}`)) || {};
                    delete notes[studentId];
                    localStorage.setItem(`memo-notes-${grade}-${term}`, JSON.stringify(notes));

                    // Update all tables
                    await updateTable();
                    await updatePendingDeliveryTable();
                    await updatePaymentRequiredTable();
                    await updateReceivedTable();

                    showToast("تم حذف الطالب بنجاح", "#dc3545");
                }
            }
        }
    }

    function addNoteEventListeners() {
        document.querySelectorAll('.note-dot').forEach(dot => {
            dot.addEventListener('click', () => {
                const studentId = dot.dataset.id;
                const notes = getStudentNotes();
                handleStudentNote(studentId, notes[studentId] ? notes[studentId].text : '');
            });
        });
    }

    async function handleStudentNote(studentId, existingNote = '') {
        const noteModal = document.getElementById('studentNoteModal');
        const noteTextarea = document.getElementById('studentNoteText');
        const noteForm = document.getElementById('studentNoteForm');

        // Add animation class to the clicked dot
        const noteDot = document.querySelector(`.note-dot[data-id="${studentId}"]`);
        if (noteDot) {
            noteDot.style.animation = 'none';
            noteDot.offsetHeight; // Trigger reflow
            noteDot.style.animation = 'ripple 0.6s ease-out';
        }

        noteTextarea.value = existingNote;
        noteModal.style.display = 'block';
        noteTextarea.focus();

        noteForm.onsubmit = async (e) => {
            e.preventDefault();
            const noteText = noteTextarea.value.trim();

            if (noteText) {
                const noteData = {
                    text: noteText,
                    date: new Date().toLocaleDateString('ar-EG'),
                    time: new Date().toLocaleTimeString('ar-EG')
                };
                await saveMemoNote(studentId, noteData);
            } else {
                await saveMemoNote(studentId, null);
            }

            noteModal.style.display = 'none';

            // Animate the dot when saving
            if (noteDot) {
                noteDot.classList.add('saving');
                setTimeout(() => noteDot.classList.remove('saving'), 500);
            }

            await updateTable();

            showToast(noteText ? "تم حفظ الملاحظة بنجاح" : "تم حذف الملاحظة", "#28a745");
        };

        // Add hover text to show note date/time
        if (noteDot && noteDot.classList.contains('has-note')) {
            const notes = await getStudentNotes();
            const noteData = notes[studentId];
            if (noteData && noteData.date) {
                noteDot.title = `آخر تحديث: ${noteData.date} - ${noteData.time}`;
            }
        }
    }

    // Search functionality
    const searchInput = document.getElementById('memosStudentSearch');
    if (searchInput) {
        searchInput.addEventListener('input', async () => {
            const searchTerm = searchInput.value.trim();
            const allStudents = await loadStudents();

            // Clear all highlights first
            document.querySelectorAll('#memosTableBody tr').forEach(row => {
                row.classList.remove('highlight');
            });

            // If search is empty, restore original order
            if (!searchTerm) {
                await updateTable(allStudents);
                return;
            }

            const filteredStudents = allStudents.filter(student =>
                student.name.includes(searchTerm) ||
                student.id.toString() === searchTerm
            );

            // If no matches found, keep current table state
            if (filteredStudents.length === 0) {
                showToast("لم يتم العثور على الطالب", "#dc3545");
                return;
            }

            // Sort students putting matches first while preserving their relative order
            const sortedStudents = [
                ...filteredStudents,
                ...allStudents.filter(student => !filteredStudents.includes(student))
            ];

            await updateTable(sortedStudents);

            // Highlight only the matched students
            const rows = document.querySelectorAll('#memosTableBody tr');
            filteredStudents.forEach(student => {
                const row = Array.from(rows).find(row =>
                    parseInt(row.querySelector('.student-number').textContent) === student.id
                );
                if (row) {
                    row.classList.add('highlight');
                    // Ensure row is visible by scrolling to it
                    row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            });
        });
    }

    // Add close handlers for note modal
    document.querySelector('#studentNoteModal .close-btn')?.addEventListener('click', () => {
        document.getElementById('studentNoteModal').style.display = 'none';
    });

    window.addEventListener('click', (event) => {
        const noteModal = document.getElementById('studentNoteModal');
        if (event.target === noteModal) {
            noteModal.style.display = 'none';
        }
    });

    // Close modal handlers
    document.querySelectorAll('.close-btn, .keyboard-close').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.modal').forEach(modal => {
                modal.style.display = 'none';
            });
        });
    });

    // Close modals when clicking outside
    window.addEventListener('click', (event) => {
        document.querySelectorAll('.modal').forEach(modal => {
            if (event.target === modal) {
                modal.style.display = 'none';
            }
        });
    });

    function showToast(message, backgroundColor) {
        if (typeof Toastify === 'function') {
            Toastify({
                text: message,
                duration: 3000,
                gravity: "top",
                position: 'right',
                backgroundColor: backgroundColor
            }).showToast();
        }
    }

    // Virtual keyboard functionality
    function createVirtualKeyboard() {
        const keyboard = document.querySelector('.virtual-keyboard');
        if (!keyboard) return;

        const keyboardLayout = [
            ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'د'],
            ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط', 'ذ'],
            ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ة', 'و', 'ز', 'ظ', 'آ'],
            ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']
        ];

        let currentInput = null;
        keyboard.innerHTML = '';

        // Create keyboard rows
        keyboardLayout.forEach(row => {
            const keyboardRow = document.createElement('div');
            keyboardRow.className = 'keyboard-row';
            
            row.forEach(key => {
                const keyButton = document.createElement('button');
                keyButton.className = 'keyboard-key';
                keyButton.textContent = key;
                keyButton.type = 'button';
                keyButton.addEventListener('click', () => {
                    if (currentInput) {
                        const start = currentInput.selectionStart;
                        const end = currentInput.selectionEnd;
                        const value = currentInput.value;
                        currentInput.value = value.slice(0, start) + key + value.slice(end);
                        currentInput.focus();
                        currentInput.setSelectionRange(start + 1, start + 1);

                        // Trigger input event for search functionality 
                        if (currentInput.id === 'memosStudentSearch') {
                            const event = new Event('input', {
                                bubbles: true,
                                cancelable: true,
                            });
                            currentInput.dispatchEvent(event);
                        }
                    }
                });
                keyboardRow.appendChild(keyButton);
            });
            keyboard.appendChild(keyboardRow);
        });

        // Add control row with backspace and space
        const controlRow = document.createElement('div');
        controlRow.className = 'keyboard-row';

        const backspace = document.createElement('button');
        backspace.className = 'keyboard-key backspace';
        backspace.innerHTML = '<i class="fas fa-backspace"></i>';
        backspace.type = 'button';
        backspace.addEventListener('click', () => {
            if (currentInput) {
                const start = currentInput.selectionStart;
                const end = currentInput.selectionEnd;
                const value = currentInput.value;
                if (start === end && start > 0) {
                    currentInput.value = value.slice(0, start - 1) + value.slice(end);
                    currentInput.setSelectionRange(start - 1, start - 1);
                } else {
                    currentInput.value = value.slice(0, start) + value.slice(end);
                    currentInput.setSelectionRange(start, start);
                }
                currentInput.focus();
                
                // Trigger input event for search
                if (currentInput.id === 'memosStudentSearch') {
                    const event = new Event('input', {
                        bubbles: true,
                        cancelable: true,
                    });
                    currentInput.dispatchEvent(event);
                }
            }
        });

        const space = document.createElement('button');
        space.className = 'keyboard-key space';
        space.textContent = 'مسافة';
        space.type = 'button';
        space.addEventListener('click', () => {
            if (currentInput) {
                const start = currentInput.selectionStart;
                const end = currentInput.selectionEnd;
                const value = currentInput.value;
                currentInput.value = value.slice(0, start) + ' ' + value.slice(end);
                currentInput.focus();
                currentInput.setSelectionRange(start + 1, start + 1);

                // Trigger input event for search
                if (currentInput.id === 'memosStudentSearch') {
                    const event = new Event('input', {
                        bubbles: true,
                        cancelable: true,
                    });
                    currentInput.dispatchEvent(event);
                }
            }
        });

        controlRow.appendChild(backspace);
        controlRow.appendChild(space);
        keyboard.appendChild(controlRow);

        // Make keyboard draggable
        const keyboardContent = document.querySelector('.keyboard-modal .modal-content');
        let isDragging = false;
        let currentX;
        let currentY;
        let initialX;
        let initialY;
        let xOffset = 0;
        let yOffset = 0;

        if (keyboardContent) {
            keyboardContent.addEventListener('mousedown', dragStart);
            document.addEventListener('mousemove', drag);
            document.addEventListener('mouseup', dragEnd);
        }

        function dragStart(e) {
            if (e.target.classList.contains('keyboard-key')) return;
            
            initialX = e.clientX - xOffset;
            initialY = e.clientY - yOffset;

            if (e.target === keyboardContent || e.target.closest('.keyboard-header')) {
                isDragging = true;
            }
        }

        function drag(e) {
            if (isDragging) {
                e.preventDefault();
                
                currentX = e.clientX - initialX;
                currentY = e.clientY - initialY;

                xOffset = currentX;
                yOffset = currentY;

                setTranslate(currentX, currentY, keyboardContent);
            }
        }

        function setTranslate(xPos, yPos, el) {
            el.style.transform = `translate(${xPos}px, ${yPos}px)`;
        }

        function dragEnd() {
            initialX = currentX;
            initialY = currentY;
            isDragging = false;
        }

        // Handle keyboard button clicks
        document.querySelectorAll('.keyboard-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.dataset.target;
                currentInput = document.getElementById(targetId);
                const keyboardModal = document.getElementById('virtualKeyboardModal');
                if (keyboardModal) {
                    keyboardModal.style.display = 'block';
                    if (currentInput) {
                        currentInput.focus();
                    }
                }
            });
        });

        // Close keyboard when clicking outside
        document.addEventListener('click', (e) => {
            const keyboardModal = document.getElementById('virtualKeyboardModal');
            if (keyboardModal && !e.target.closest('.modal-content') && !e.target.closest('.keyboard-btn')) {
                keyboardModal.style.display = 'none';
            }
        });
    }

    // Initialize keyboard
    createVirtualKeyboard();

    // Add click handler for received button
    const receivedBtn = document.querySelector('.received-btn');
    const receivedModal = document.getElementById('receivedModal');

    if (receivedBtn) {
        receivedBtn.addEventListener('click', () => {
            updateReceivedTable();
            receivedModal.style.display = 'block';
        });
    }

    // Function to update received table
    async function updateReceivedTable() {
        const students = await loadStudents();
        const receivedStudents = students.filter(student => student.status === 'received');
        const tableBody = document.getElementById('receivedTableBody');

        if (!tableBody) return;

        tableBody.innerHTML = receivedStudents.map((student, index) => `
            <tr>
                <td>
                    <span class="student-number">${index + 1}</span>
                    <span class="note-dot ${hasNote(student.id) ? 'has-note' : ''}"
                          data-id="${student.id}"
                          title="${getNoteTitle(student.id)}">
                        <i class="fas fa-circle"></i>
                    </span>
                </td>
                <td>${student.id}</td>
                <td>${student.name}</td>
                <td>
                    <span class="memo-status status-${student.status}">
                        ${getStatusText(student.status)}
                    </span>
                </td>
                <td>
                    <div class="action-buttons">
                        <button class="action-btn edit-btn" data-id="${student.id}">
                            <i class="fas fa-edit"></i>
                            تغيير الحالة
                        </button>
                        <button class="action-btn delete-btn" data-id="${student.id}">
                            <i class="fas fa-trash"></i>
                            حذف
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

        // Add event listeners to the new table
        await addTableEventListeners();
        addNoteEventListeners();
    }

    // Add new modals to close handlers
    document.querySelectorAll('.close-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (pendingDeliveryModal) pendingDeliveryModal.style.display = 'none';
            if (paymentRequiredModal) paymentRequiredModal.style.display = 'none';
            if (receivedModal) receivedModal.style.display = 'none';
        });
    });

    window.addEventListener('click', (event) => {
        if (event.target === pendingDeliveryModal) {
            pendingDeliveryModal.style.display = 'none';
        }
        if (event.target === paymentRequiredModal) {
            paymentRequiredModal.style.display = 'none';
        }
        if (event.target === receivedModal) {
            receivedModal.style.display = 'none';
        }
    });

    // Initial table update
    originalUpdateTable = updateTable;
    updateTable = async function(students) {
        await originalUpdateTable(students);
        const pendingDeliveryModal = document.getElementById('pendingDeliveryModal');
        const paymentRequiredModal = document.getElementById('paymentRequiredModal');
        if (pendingDeliveryModal && pendingDeliveryModal.style.display === 'block') {
            await updatePendingDeliveryTable();
        }
        if (paymentRequiredModal && paymentRequiredModal.style.display === 'block') {
            await updatePaymentRequiredTable();
        }
        if (receivedModal && receivedModal.style.display === 'block') {
            await updateReceivedTable();
        }
    };

    // Add new buttons event listeners
    const pendingDeliveryBtn = document.querySelector('.pending-delivery-btn');
    const paymentRequiredBtn = document.querySelector('.payment-required-btn');
    const pendingDeliveryModal = document.getElementById('pendingDeliveryModal');
    const paymentRequiredModal = document.getElementById('paymentRequiredModal');

    if (pendingDeliveryBtn) {
        pendingDeliveryBtn.addEventListener('click', () => {
            updatePendingDeliveryTable();
            pendingDeliveryModal.style.display = 'block';
        });
    }

    if (paymentRequiredBtn) {
        paymentRequiredBtn.addEventListener('click', () => {
            updatePaymentRequiredTable();
            paymentRequiredModal.style.display = 'block';
        });
    }

    // Function to update pending delivery table
    async function updatePendingDeliveryTable() {
        const students = await loadStudents();
        const pendingStudents = students.filter(student => student.status === 'pending');
        const tableBody = document.getElementById('pendingDeliveryTableBody');

        if (!tableBody) return;

        tableBody.innerHTML = pendingStudents.map((student, index) => `
            <tr>
                <td>
                    <span class="student-number">${index + 1}</span>
                    <span class="note-dot ${hasNote(student.id) ? 'has-note' : ''}"
                          data-id="${student.id}"
                          title="${getNoteTitle(student.id)}">
                        <i class="fas fa-circle"></i>
                    </span>
                </td>
                <td>${student.id}</td>
                <td>${student.name}</td>
                <td>
                    <span class="memo-status status-${student.status}">
                        ${getStatusText(student.status)}
                    </span>
                </td>
                <td>
                    <div class="action-buttons">
                        <button class="action-btn edit-btn" data-id="${student.id}">
                            <i class="fas fa-edit"></i>
                            تغيير الحالة
                        </button>
                        <button class="action-btn delete-btn" data-id="${student.id}">
                            <i class="fas fa-trash"></i>
                            حذف
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

        // Add event listeners to the new table
        await addTableEventListeners();
        addNoteEventListeners();
    }

    // Function to update payment required table
    async function updatePaymentRequiredTable() {
        const students = await loadStudents();
        const unpaidStudents = students.filter(student => student.status === 'none');
        const tableBody = document.getElementById('paymentRequiredTableBody');

        if (!tableBody) return;

        tableBody.innerHTML = unpaidStudents.map((student, index) => `
            <tr>
                <td>
                    <span class="student-number">${index + 1}</span>
                    <span class="note-dot ${hasNote(student.id) ? 'has-note' : ''}"
                          data-id="${student.id}"
                          title="${getNoteTitle(student.id)}">
                        <i class="fas fa-circle"></i>
                    </span>
                </td>
                <td>${student.id}</td>
                <td>${student.name}</td>
                <td>
                    <span class="memo-status status-${student.status}">
                        ${getStatusText(student.status)}
                    </span>
                </td>
                <td>
                    <div class="action-buttons">
                        <button class="action-btn edit-btn" data-id="${student.id}">
                            <i class="fas fa-edit"></i>
                            تغيير الحالة
                        </button>
                        <button class="action-btn delete-btn" data-id="${student.id}">
                            <i class="fas fa-trash"></i>
                            حذف
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

        // Add event listeners to the new table
        await addTableEventListeners();
        addNoteEventListeners();
    }

    // Helper functions
    function hasNote(studentId) {
        const notes = getStudentNotes();
        return !!notes[studentId];
    }

    function getNoteTitle(studentId) {
        const notes = getStudentNotes();
        const note = notes[studentId];
        return note ? `آخر تحديث: ${note.date} - ${note.time}` : 'إضافة ملاحظة';
    }

    // Add new modals to close handlers
    document.querySelectorAll('.close-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (pendingDeliveryModal) pendingDeliveryModal.style.display = 'none';
            if (paymentRequiredModal) paymentRequiredModal.style.display = 'none';
            if (receivedModal) receivedModal.style.display = 'none';
        });
    });

    window.addEventListener('click', (event) => {
        if (event.target === pendingDeliveryModal) {
            pendingDeliveryModal.style.display = 'none';
        }
        if (event.target === paymentRequiredModal) {
            paymentRequiredModal.style.display = 'none';
        }
        if (event.target === receivedModal) {
            receivedModal.style.display = 'none';
        }
    });

    updateTable();
});
