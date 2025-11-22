// Configuration
const CONFIG = {
    APP_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbwiieWg5enSU0V0kTXoF8vt1k2puTMDjgwGfjtafNOZ7zqZvfu1wCsXFvncwMlcz0Ku/exec'
};

// Global State
let currentUser = null;
let exams = [];
let currentTest = null;
let userAnswers = [];
let currentQuestionIndex = 0;
let testStartTime = null;
let timerInterval = null;

// DOM Ready
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
    setupEventListeners();
    checkAuthStatus();
});

function initializeApp() {
    // Check if user is logged in
    const savedUser = localStorage.getItem('currentUser');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        updateNavigation();
        showSection('dashboard');
        loadDashboardData();
    } else {
        showSection('home');
    }
}

function setupEventListeners() {
    // Form submissions
    document.getElementById('loginForm').addEventListener('submit', handleLogin);
    document.getElementById('registerForm').addEventListener('submit', handleRegister);
    document.getElementById('addExamForm').addEventListener('submit', handleAddExam);
    
    // Navigation toggle for mobile
    document.getElementById('navToggle').addEventListener('click', toggleMobileNav);
}

// API Functions
async function apiCall(action, params = {}) {
    showLoading();
    
    try {
        const url = new URL(CONFIG.APP_SCRIPT_URL);
        url.searchParams.append('action', action);
        
        // Add parameters to URL
        Object.keys(params).forEach(key => {
            url.searchParams.append(key, params[key]);
        });

        const response = await fetch(url.toString(), {
            method: 'GET',
            mode: 'no-cors'
        });

        // Since we can't read response with no-cors, we'll use a different approach
        // We'll use POST requests for actions that modify data
        return await makePostRequest(action, params);
        
    } catch (error) {
        console.error('API Call Error:', error);
        showToast('Network error. Please try again.', 'error');
        return { success: false, message: 'Network error' };
    } finally {
        hideLoading();
    }
}

async function makePostRequest(action, params) {
    try {
        const formData = new URLSearchParams();
        formData.append('action', action);
        
        Object.keys(params).forEach(key => {
            formData.append(key, params[key]);
        });

        const response = await fetch(CONFIG.APP_SCRIPT_URL, {
            method: 'POST',
            body: formData,
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            }
        });

        const data = await response.json();
        return data;
    } catch (error) {
        console.error('POST Request Error:', error);
        throw error;
    }
}

// Auth Functions
async function handleLogin(e) {
    e.preventDefault();
    
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    const result = await apiCall('login', { email, password });
    
    if (result.success) {
        currentUser = result.user;
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        showToast('Login successful!', 'success');
        updateNavigation();
        showSection('dashboard');
        loadDashboardData();
    } else {
        showToast(result.message, 'error');
    }
}

async function handleRegister(e) {
    e.preventDefault();
    
    const name = document.getElementById('regName').value;
    const email = document.getElementById('regEmail').value;
    const phone = document.getElementById('regPhone').value;
    const password = document.getElementById('regPassword').value;

    const result = await apiCall('register', { name, email, phone, password });
    
    if (result.success) {
        showToast('Registration successful! Please login.', 'success');
        showSection('login');
        document.getElementById('registerForm').reset();
    } else {
        showToast(result.message, 'error');
    }
}

function logout() {
    currentUser = null;
    localStorage.removeItem('currentUser');
    updateNavigation();
    showSection('home');
    showToast('Logged out successfully', 'success');
}

// Navigation Functions
function showSection(sectionId) {
    // Hide all sections
    document.querySelectorAll('.section').forEach(section => {
        section.classList.remove('active');
    });
    
    // Show target section
    document.getElementById(sectionId).classList.add('active');
    
    // Load section-specific data
    switch(sectionId) {
        case 'exams':
            loadExams();
            break;
        case 'results':
            loadUserResults();
            break;
        case 'dashboard':
            loadDashboardData();
            break;
    }
}

function updateNavigation() {
    const userSection = document.getElementById('userSection');
    
    if (currentUser) {
        userSection.innerHTML = `
            <span>Welcome, ${currentUser.name}</span>
            ${currentUser.isAdmin ? '<button class="btn-admin" onclick="showAdminPanel()">Admin Panel</button>' : ''}
            <a href="#" onclick="logout()">Logout</a>
        `;
        
        document.getElementById('userName').textContent = currentUser.name;
        document.getElementById('adminPanel').style.display = currentUser.isAdmin ? 'block' : 'none';
    } else {
        userSection.innerHTML = `
            <a href="#" onclick="showSection('login')">Login</a>
            <a href="#" onclick="showSection('register')">Register</a>
        `;
    }
}

function toggleMobileNav() {
    document.getElementById('navLinks').classList.toggle('active');
}

// Exam Functions
async function loadExams() {
    const result = await apiCall('getExams');
    
    if (result.success) {
        exams = result.exams;
        displayExams(exams);
    } else {
        showToast('Failed to load exams', 'error');
    }
}

function displayExams(examsList) {
    const container = document.getElementById('examsList');
    
    if (examsList.length === 0) {
        container.innerHTML = '<p>No exams available at the moment.</p>';
        return;
    }
    
    container.innerHTML = examsList.map(exam => `
        <div class="exam-card ${exam.price > 0 ? 'premium' : 'free'}">
            <div class="exam-header">
                <div>
                    <h3>${exam.title}</h3>
                    <p>Type: ${exam.type.toUpperCase()}</p>
                </div>
                <span class="exam-badge ${exam.price > 0 ? 'badge-premium' : 'badge-free'}">
                    ${exam.price > 0 ? 'Premium' : 'Free'}
                </span>
            </div>
            <div class="exam-price">
                ${exam.price > 0 ? `₹${exam.price}` : 'FREE'}
            </div>
            <div class="exam-actions">
                ${exam.price > 0 ? 
                    `<button class="btn-primary" onclick="startPayment('${exam.id}')">Buy Now</button>` :
                    `<button class="btn-primary" onclick="startMockTest('${exam.id}')">Start Test</button>`
                }
            </div>
        </div>
    `).join('');
}

function filterExams(filter) {
    let filteredExams = exams;
    
    switch(filter) {
        case 'neet':
            filteredExams = exams.filter(exam => exam.type === 'neet');
            break;
        case 'jee':
            filteredExams = exams.filter(exam => exam.type === 'jee');
            break;
        case 'free':
            filteredExams = exams.filter(exam => exam.price === 0);
            break;
        case 'paid':
            filteredExams = exams.filter(exam => exam.price > 0);
            break;
    }
    
    // Update filter buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');
    
    displayExams(filteredExams);
}

// Mock Test Functions
function startMockTest(examId) {
    const exam = exams.find(e => e.id === examId);
    if (!exam) return;
    
    currentTest = {
        examId: exam.id,
        examTitle: exam.title,
        questions: generateMockQuestions(exam.type),
        startTime: new Date()
    };
    
    userAnswers = new Array(currentTest.questions.length).fill(null);
    currentQuestionIndex = 0;
    testStartTime = Date.now();
    
    showSection('mockTest');
    displayQuestion();
    startTimer();
}

function generateMockQuestions(examType) {
    // This is sample data - you'll replace this with actual questions
    const sampleQuestions = [
        {
            question: "What is the chemical symbol for Gold?",
            options: ["Go", "Gd", "Au", "Ag"],
            correctAnswer: 2
        },
        {
            question: "Which planet is known as the Red Planet?",
            options: ["Venus", "Mars", "Jupiter", "Saturn"],
            correctAnswer: 1
        },
        {
            question: "What is the capital of France?",
            options: ["London", "Berlin", "Paris", "Madrid"],
            correctAnswer: 2
        },
        {
            question: "Who developed the theory of relativity?",
            options: ["Newton", "Einstein", "Galileo", "Tesla"],
            correctAnswer: 1
        },
        {
            question: "What is the largest mammal in the world?",
            options: ["Elephant", "Blue Whale", "Giraffe", "Polar Bear"],
            correctAnswer: 1
        }
    ];
    
    return sampleQuestions.map((q, index) => ({
        id: index + 1,
        question: q.question,
        options: q.options,
        correctAnswer: q.correctAnswer
    }));
}

function displayQuestion() {
    if (!currentTest) return;
    
    const question = currentTest.questions[currentQuestionIndex];
    const progress = ((currentQuestionIndex + 1) / currentTest.questions.length) * 100;
    
    document.getElementById('testTitle').textContent = currentTest.examTitle;
    document.getElementById('currentQuestion').textContent = currentQuestionIndex + 1;
    document.getElementById('totalQuestions').textContent = currentTest.questions.length;
    document.getElementById('progressFill').style.width = `${progress}%`;
    
    document.getElementById('questionText').textContent = `Q${currentQuestionIndex + 1}: ${question.question}`;
    
    const optionsContainer = document.getElementById('optionsContainer');
    optionsContainer.innerHTML = question.options.map((option, index) => `
        <div class="option ${userAnswers[currentQuestionIndex] === index ? 'selected' : ''}" 
             onclick="selectOption(${index})">
            ${String.fromCharCode(65 + index)}. ${option}
        </div>
    `).join('');
    
    // Update navigation buttons
    document.getElementById('prevBtn').style.display = currentQuestionIndex > 0 ? 'block' : 'none';
    document.getElementById('nextBtn').style.display = currentQuestionIndex < currentTest.questions.length - 1 ? 'block' : 'none';
    document.getElementById('submitBtn').style.display = currentQuestionIndex === currentTest.questions.length - 1 ? 'block' : 'none';
}

function selectOption(optionIndex) {
    userAnswers[currentQuestionIndex] = optionIndex;
    displayQuestion(); // Refresh to show selection
}

function nextQuestion() {
    if (currentQuestionIndex < currentTest.questions.length - 1) {
        currentQuestionIndex++;
        displayQuestion();
    }
}

function previousQuestion() {
    if (currentQuestionIndex > 0) {
        currentQuestionIndex--;
        displayQuestion();
    }
}

function startTimer() {
    let seconds = 0;
    timerInterval = setInterval(() => {
        seconds++;
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        document.getElementById('timer').textContent = 
            `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    }, 1000);
}

async function submitTest() {
    clearInterval(timerInterval);
    
    // Calculate results
    const timeTaken = Math.floor((Date.now() - testStartTime) / 1000);
    const correctAnswers = userAnswers.reduce((count, answer, index) => {
        return count + (answer === currentTest.questions[index].correctAnswer ? 1 : 0);
    }, 0);
    
    const totalQuestions = currentTest.questions.length;
    const score = (correctAnswers / totalQuestions) * 100;
    
    // Save result
    const result = await apiCall('saveResult', {
        user_id: currentUser.id,
        exam_id: currentTest.examId,
        score: score,
        total_questions: totalQuestions,
        correct_answers: correctAnswers,
        time_taken: timeTaken
    });
    
    if (result.success) {
        showToast('Test submitted successfully!', 'success');
        showSection('dashboard');
        loadDashboardData();
    } else {
        showToast('Failed to save result', 'error');
    }
    
    // Reset test state
    currentTest = null;
    userAnswers = [];
}

// Results Functions
async function loadUserResults() {
    if (!currentUser) return;
    
    const result = await apiCall('getResults', { user_id: currentUser.id });
    
    if (result.success) {
        displayResults(result.results);
    } else {
        showToast('Failed to load results', 'error');
    }
}

function displayResults(results) {
    const container = document.getElementById('resultsList');
    
    if (results.length === 0) {
        container.innerHTML = '<p>No test results found.</p>';
        return;
    }
    
    container.innerHTML = results.map(result => {
        const scoreClass = result.percentage >= 70 ? 'score-high' : 
                          result.percentage >= 50 ? 'score-medium' : 'score-low';
        
        return `
            <div class="result-card">
                <div>
                    <h4>${result.exam_title}</h4>
                    <small>${new Date(result.created_at).toLocaleDateString()}</small>
                </div>
                <div>${result.correct_answers}/${result.total_questions}</div>
                <div>${Math.floor(result.time_taken / 60)}m ${result.time_taken % 60}s</div>
                <div class="result-score">
                    <div class="score-circle ${scoreClass}">
                        ${parseFloat(result.percentage)}%
                    </div>
                </div>
                <button class="btn-secondary" onclick="viewResultDetails('${result.result_id}')">
                    Details
                </button>
            </div>
        `;
    }).join('');
}

// Dashboard Functions
async function loadDashboardData() {
    if (!currentUser) return;
    
    // Load user results for stats
    const result = await apiCall('getResults', { user_id: currentUser.id });
    
    if (result.success) {
        const results = result.results;
        const totalTests = results.length;
        const totalTime = results.reduce((sum, result) => sum + result.time_taken, 0);
        const avgScore = results.length > 0 ? 
            results.reduce((sum, result) => sum + parseFloat(result.percentage), 0) / results.length : 0;
        
        document.getElementById('totalTests').textContent = totalTests;
        document.getElementById('avgScore').textContent = avgScore.toFixed(1) + '%';
        document.getElementById('totalTime').textContent = Math.floor(totalTime / 60) + 'm';
    }
    
    // Load admin stats if admin
    if (currentUser.isAdmin) {
        loadAdminStats();
    }
}

// Admin Functions
function showAdminPanel() {
    showSection('adminPanelSection');
    loadAdminStats();
    loadAdminExams();
}

async function loadAdminStats() {
    const result = await apiCall('getDashboardStats');
    
    if (result.success) {
        const stats = result.stats;
        document.getElementById('adminTotalUsers').textContent = stats.total_users;
        document.getElementById('adminTotalTests').textContent = stats.total_results;
        document.getElementById('adminTotalRevenue').textContent = '₹' + stats.total_revenue;
    }
}

async function loadAdminExams() {
    const result = await apiCall('getExams');
    
    if (result.success) {
        displayAdminExams(result.exams);
    }
}

function displayAdminExams(examsList) {
    const container = document.getElementById('adminExamsList');
    
    container.innerHTML = `
        <div class="admin-table">
            <table>
                <thead>
                    <tr>
                        <th>Title</th>
                        <th>Type</th>
                        <th>Price</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${examsList.map(exam => `
                        <tr>
                            <td>${exam.title}</td>
                            <td>${exam.type.toUpperCase()}</td>
                            <td>${exam.price > 0 ? '₹' + exam.price : 'Free'}</td>
                            <td>${exam.is_active ? 'Active' : 'Inactive'}</td>
                            <td>
                                <button class="btn-secondary" onclick="editExam('${exam.id}')">
                                    Edit
                                </button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

function openAdminTab(tabName) {
    // Hide all tab contents
    document.querySelectorAll('.admin-tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Remove active class from all tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Show selected tab and activate button
    document.getElementById(tabName).classList.add('active');
    event.target.classList.add('active');
    
    // Load tab data
    switch(tabName) {
        case 'usersTab':
            loadAdminUsers();
            break;
        case 'resultsTab':
            loadAdminResults();
            break;
    }
}

async function loadAdminUsers() {
    const result = await apiCall('getAllUsers', { admin_email: currentUser.email });
    
    if (result.success) {
        displayAdminUsers(result.users);
    }
}

function displayAdminUsers(users) {
    const container = document.getElementById('adminUsersList');
    
    container.innerHTML = `
        <div class="admin-table">
            <table>
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>Joined</th>
                    </tr>
                </thead>
                <tbody>
                    ${users.map(user => `
                        <tr>
                            <td>${user.name}</td>
                            <td>${user.email}</td>
                            <td>${user.phone || 'N/A'}</td>
                            <td>${new Date(user.created_at).toLocaleDateString()}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

async function loadAdminResults() {
    const result = await apiCall('getAllResults', { admin_email: currentUser.email });
    
    if (result.success) {
        displayAdminResults(result.results);
    }
}

function displayAdminResults(results) {
    const container = document.getElementById('adminResultsList');
    
    container.innerHTML = `
        <div class="admin-table">
            <table>
                <thead>
                    <tr>
                        <th>User</th>
                        <th>Exam</th>
                        <th>Score</th>
                        <th>Time</th>
                        <th>Date</th>
                    </tr>
                </thead>
                <tbody>
                    ${results.map(result => `
                        <tr>
                            <td>${result.user_name}</td>
                            <td>${result.exam_title}</td>
                            <td>${parseFloat(result.percentage)}%</td>
                            <td>${Math.floor(result.time_taken / 60)}m</td>
                            <td>${new Date(result.created_at).toLocaleDateString()}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

function showAddExamForm() {
    document.getElementById('addExamModal').style.display = 'block';
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

async function handleAddExam(e) {
    e.preventDefault();
    
    const title = document.getElementById('examTitle').value;
    const type = document.getElementById('examType').value;
    const price = document.getElementById('examPrice').value;
    const is_active = document.getElementById('examActive').checked;
    
    const result = await apiCall('updateExam', {
        admin_email: currentUser.email,
        exam_id: '', // Empty for new exam
        title,
        type,
        price,
        is_active: is_active.toString()
    });
    
    if (result.success) {
        showToast('Exam added successfully!', 'success');
        closeModal('addExamModal');
        document.getElementById('addExamForm').reset();
        loadAdminExams();
    } else {
        showToast(result.message, 'error');
    }
}

// Payment Functions (Simulated)
function startPayment(examId) {
    const exam = exams.find(e => e.id === examId);
    if (!exam) return;
    
    // Simulate payment process
    if (confirm(`Proceed with payment of ₹${exam.price} for ${exam.title}?`)) {
        simulatePayment(exam);
    }
}

function simulatePayment(exam) {
    showLoading();
    
    // Simulate payment processing
    setTimeout(async () => {
        const transactionId = 'TXN_' + Math.random().toString(36).substr(2, 9).toUpperCase();
        
        const result = await apiCall('verifyPayment', {
            user_id: currentUser.id,
            exam_id: exam.id,
            amount: exam.price,
            transaction_id: transactionId
        });
        
        hideLoading();
        
        if (result.success) {
            showToast('Payment successful! You can now take the test.', 'success');
            // Enable the test for the user
            startMockTest(exam.id);
        } else {
            showToast('Payment verification failed', 'error');
        }
    }, 2000);
}

// Utility Functions
function showLoading() {
    document.getElementById('loading').style.display = 'flex';
}

function hideLoading() {
    document.getElementById('loading').style.display = 'none';
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

function checkAuthStatus() {
    if (!currentUser && window.location.hash !== '#home') {
        showSection('home');
    }
}

// Close modal when clicking outside
window.onclick = function(event) {
    const modals = document.getElementsByClassName('modal');
    for (let modal of modals) {
        if (event.target === modal) {
            modal.style.display = 'none';
        }
    }
}

// Initialize the app
initializeApp();