let hiddenFoodIds = JSON.parse(localStorage.getItem('hiddenFoodIds')) || [];
let customFoodOrder = JSON.parse(localStorage.getItem('customFoodOrder')) || {};
let pinnedFoodIds = JSON.parse(localStorage.getItem('pinnedFoodIds')) || [];
let isFoodDBEditMode = false;
let selectedFoodDbIds = new Set();
let dbSortable = null;

function getEstimatedWeight(food) {
    if (food.weightPerServing) return food.weightPerServing;
    let m = food.name.match(/(\d+)\s*(g|ml)/i);
    if (m) return parseFloat(m[1]);
    if (food.name.includes('100g')) return 100;

    if (food.name.includes('大碗') || food.name.includes('大份')) return 280;
    if (food.name.includes('小碗') || food.name.includes('小份')) return 160;
    if (food.name.includes('大杯')) return 650;
    if (food.name.includes('中杯')) return 400;
    if (food.name.includes('小杯')) return 250;

    const categoryEstimates = {
        'street': 220,
        'bento': 450,
        'breakfast': 120,
        'store': 150,
        'raw': 100,
        'fruit': 150,
        'drink': 350,
        'supp': 30,
        'cheat': 180
    };
    return categoryEstimates[food.categoryId] || 100;
}


// Firebase Config
const firebaseConfig = {
  apiKey: "AIzaSyBr2YDukv10alEJMleNnSx7dA34jI65HVg",
  authDomain: "ai-fitness-app-e5bd5.firebaseapp.com",
  projectId: "ai-fitness-app-e5bd5",
  storageBucket: "ai-fitness-app-e5bd5.firebasestorage.app",
  messagingSenderId: "532114144149",
  appId: "1:532114144149:web:47731895202060009d949c"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
// Persistence removed to prevent iOS Safari multi-tab IndexedDB lockups

// Auth State Observer
setTimeout(() => {
    const loader = document.getElementById('global-loader');
    if (loader && loader.style.display !== 'none') {
        console.warn("Firebase Auth timeout. Forcing login screen.");
        loader.style.display = 'none';
        document.getElementById('view-auth').style.display = 'flex';
        document.getElementById('main-app').style.display = 'none';
        auth.signOut().catch(()=>{});
    }
}, 4000);

auth.onAuthStateChanged((user) => {
    document.getElementById('global-loader').style.display = 'none';
    
    if (user) {
        document.getElementById('view-auth').style.display = 'none';
        document.getElementById('main-app').style.display = 'block';
        
        // Setup Firestore listener for this user
        setupFirestoreListener(user.uid);
    } else {
        document.getElementById('view-auth').style.display = 'flex';
        document.getElementById('main-app').style.display = 'none';
        
        if (typeof unsubscribeFirestore === 'function') unsubscribeFirestore();
    }
});

// Fix iOS PWA background suspension: re-subscribe onSnapshot when app comes to foreground.
// The onSnapshot listener (with hasPendingWrites) already handles diff-and-apply logic;
// we just need to make sure the websocket is alive after being backgrounded.
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && auth.currentUser) {
        console.log("App resumed. Re-subscribing Firestore listener...");
        setupFirestoreListener(auth.currentUser.uid);
    }
});

function handleLogin() {
    const email = document.getElementById('auth-email').value;
    const password = document.getElementById('auth-password').value;
    const errorEl = document.getElementById('auth-error');
    
    if (!email || !password) {
        errorEl.innerText = '請輸入信箱與密碼';
        errorEl.style.display = 'block';
        return;
    }
    
    auth.signInWithEmailAndPassword(email, password)
        .then(() => { errorEl.style.display = 'none'; })
        .catch((error) => {
            errorEl.innerText = error.message;
            errorEl.style.display = 'block';
        });
}

function handleSignup() {
    const email = document.getElementById('auth-email').value;
    const password = document.getElementById('auth-password').value;
    const errorEl = document.getElementById('auth-error');
    
    if (!email || !password) {
        errorEl.innerText = '請輸入信箱與密碼';
        errorEl.style.display = 'block';
        return;
    }
    
    auth.createUserWithEmailAndPassword(email, password)
        .then(() => { errorEl.style.display = 'none'; })
        .catch((error) => {
            errorEl.innerText = error.message;
            errorEl.style.display = 'block';
        });
}

function handleLogout() {
    if (confirm("確定要登出嗎？")) {
        const btn = document.querySelector('[onclick="handleLogout()"]');
        if (btn) {
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 登出中...';
            btn.style.pointerEvents = 'none';
            btn.style.opacity = '0.7';
        }

        const forceClearAndReload = () => {
            const syncableKeys = ['fitness_profile', 'fitness_logs', 'fitness_daily', 'fitness_routines', 'fitness_templates', 'fitness_routine_plan', 'customFoods', 'foodOverrides', 'favoriteFoodIds', 'fitness_theme', 'hiddenFoodIds', 'customFoodOrder', 'pinnedFoodIds', 'last_updated', 'gemini_api_key'];
            syncableKeys.forEach(k => localStorage.removeItem(k));
            setTimeout(() => { window.location.reload(true); }, 100);
        };

        // 不在登出時 saveToFirestore，因為每次修改已即時上傳
        // 登出時存舊資料反而會蓋掉其他裝置剛寫入的新資料
        setTimeout(forceClearAndReload, 3000); // failsafe
        auth.signOut().finally(() => {
            forceClearAndReload();
        });
    }
}

let unsubscribeFirestore = null;

function saveToFirestore() {
    const user = auth.currentUser;
    if (!user) return Promise.resolve();
    
    const dataToSave = {
        fitness_profile: JSON.stringify(typeof userProfile !== 'undefined' ? userProfile : {}) || '{}',
        fitness_logs: JSON.stringify(typeof logs !== 'undefined' ? logs : []) || '[]',
        fitness_daily: JSON.stringify(typeof dailyData !== 'undefined' ? dailyData : {}) || '{}',
        fitness_routines: JSON.stringify(typeof WORKOUT_ROUTINES !== 'undefined' ? WORKOUT_ROUTINES : {}) || '{}',
        fitness_templates: JSON.stringify(typeof window.FITNESS_TEMPLATES !== 'undefined' ? window.FITNESS_TEMPLATES : []) || '[]',
        fitness_routine_plan: JSON.stringify(typeof fitnessRoutinePlan !== 'undefined' ? fitnessRoutinePlan : {}) || '{}',
        customFoods: JSON.stringify(typeof customFoods !== 'undefined' ? customFoods : []) || '[]',
        foodOverrides: JSON.stringify(typeof foodOverrides !== 'undefined' ? foodOverrides : {}) || '{}',
        favoriteFoodIds: JSON.stringify(typeof favoriteFoodIds !== 'undefined' ? favoriteFoodIds : []) || '[]',
        hiddenFoodIds: JSON.stringify(typeof hiddenFoodIds !== 'undefined' ? hiddenFoodIds : []) || '[]',
        customFoodOrder: JSON.stringify(typeof customFoodOrder !== 'undefined' ? customFoodOrder : {}) || '{}',
        pinnedFoodIds: JSON.stringify(typeof pinnedFoodIds !== 'undefined' ? pinnedFoodIds : []) || '[]',
        fitness_theme: document.body.getAttribute('data-theme') || 'light',
        last_updated: firebase.firestore.FieldValue.serverTimestamp()
    };
    
    const localGeminiKey = localStorage.getItem('gemini_api_key');
    if (localGeminiKey) {
        dataToSave.gemini_api_key = localGeminiKey;
    }
    
    return db.collection('users').doc(user.uid).set(dataToSave, { merge: true }).catch(err => {
        console.error("Firestore save failed:", err);
        alert("雲端存檔失敗：" + err.message + "\n如果您剛好要登出，請稍等2秒再登出，以免中斷上傳。");
    });
}

window.setAndSync = function(key, value) {
    try {
        localStorage.setItem(key, value);
        localStorage.setItem('pending_sync_time', Date.now().toString());
    } catch(e) {
        console.warn('localStorage setItem failed, bypassing for cloud sync:', e);
    }
    const syncableKeys = ['fitness_profile', 'fitness_logs', 'fitness_daily', 'fitness_routines', 'fitness_templates', 'fitness_routine_plan', 'customFoods', 'foodOverrides', 'favoriteFoodIds', 'fitness_theme', 'hiddenFoodIds', 'customFoodOrder', 'pinnedFoodIds', 'gemini_api_key'];
    if (syncableKeys.includes(key) && auth.currentUser) {
        return saveToFirestore();
    }
    return Promise.resolve();
};

function setupFirestoreListener(uid) {
    if (typeof unsubscribeFirestore === 'function') unsubscribeFirestore();
    
    unsubscribeFirestore = db.collection('users').doc(uid).onSnapshot({ includeMetadataChanges: true }, (doc) => {
        if (doc.exists) {
            // 只有「本裝置自己的 write 反射回來」才忽略，真正從其他裝置來的更新一定要套用
            if (doc.metadata.hasPendingWrites) {
                console.log("Own write reflection. Skipping to avoid overwrite loop.");
                return;
            }

            const data = doc.data();
            let changed = false;
            
            // Compare and update only if different from current memory state
            const currentProfileStr = JSON.stringify(typeof userProfile !== 'undefined' ? userProfile : {});
            if (data.fitness_profile && data.fitness_profile !== currentProfileStr) {
                userProfile = JSON.parse(data.fitness_profile);
                changed = true;
            }
            
            const currentLogsStr = JSON.stringify(typeof logs !== 'undefined' ? logs : []);
            if (data.fitness_logs && data.fitness_logs !== currentLogsStr) {
                logs = JSON.parse(data.fitness_logs);
                changed = true;
            }
            
            const currentDailyStr = JSON.stringify(typeof dailyData !== 'undefined' ? dailyData : {});
            if (data.fitness_daily && data.fitness_daily !== currentDailyStr) {
                dailyData = JSON.parse(data.fitness_daily);
                changed = true;
            }
            
            const currentRoutinesStr = JSON.stringify(typeof WORKOUT_ROUTINES !== 'undefined' ? WORKOUT_ROUTINES : {});
            if (data.fitness_routines && data.fitness_routines !== currentRoutinesStr) {
                WORKOUT_ROUTINES = JSON.parse(data.fitness_routines);
                changed = true;
            }
            
            const currentTemplatesStr = JSON.stringify(typeof window.FITNESS_TEMPLATES !== 'undefined' ? window.FITNESS_TEMPLATES : []);
            if (data.fitness_templates && data.fitness_templates !== currentTemplatesStr) {
                window.FITNESS_TEMPLATES = JSON.parse(data.fitness_templates);
                changed = true;
            }
            
            const currentRoutinePlanStr = JSON.stringify(typeof fitnessRoutinePlan !== 'undefined' ? fitnessRoutinePlan : {});
            if (data.fitness_routine_plan && data.fitness_routine_plan !== currentRoutinePlanStr) {
                fitnessRoutinePlan = JSON.parse(data.fitness_routine_plan);
                changed = true;
            }
            
            const currentCustomFoodsStr = JSON.stringify(typeof customFoods !== 'undefined' ? customFoods : []);
            if (data.customFoods && data.customFoods !== currentCustomFoodsStr) {
                customFoods = JSON.parse(data.customFoods);
                changed = true;
            }
            
            const currentFavoriteFoodIdsStr = JSON.stringify(typeof favoriteFoodIds !== 'undefined' ? favoriteFoodIds : []);
            if (data.favoriteFoodIds && data.favoriteFoodIds !== currentFavoriteFoodIdsStr) {
                favoriteFoodIds = JSON.parse(data.favoriteFoodIds);
                changed = true;
            }
            
            const currentHiddenFoodsStr = JSON.stringify(typeof hiddenFoodIds !== 'undefined' ? hiddenFoodIds : []);
            if (data.hiddenFoodIds && data.hiddenFoodIds !== currentHiddenFoodsStr) {
                hiddenFoodIds = JSON.parse(data.hiddenFoodIds);
                changed = true;
            }
            
            const currentCustomOrderStr = JSON.stringify(typeof customFoodOrder !== 'undefined' ? customFoodOrder : {});
            if (data.customFoodOrder && data.customFoodOrder !== currentCustomOrderStr) {
                customFoodOrder = JSON.parse(data.customFoodOrder);
                changed = true;
            }

            const currentPinnedStr = JSON.stringify(typeof pinnedFoodIds !== 'undefined' ? pinnedFoodIds : []);
            if (data.pinnedFoodIds && data.pinnedFoodIds !== currentPinnedStr) {
                pinnedFoodIds = JSON.parse(data.pinnedFoodIds);
                changed = true;
            }

            const currentFoodOverridesStr = JSON.stringify(typeof foodOverrides !== 'undefined' ? foodOverrides : {});
            if (data.foodOverrides && data.foodOverrides !== currentFoodOverridesStr) {
                try {
                    foodOverrides = JSON.parse(data.foodOverrides);
                    if (typeof applyFoodOverrides === 'function') applyFoodOverrides();
                    changed = true;
                } catch(e) { console.error('Error parsing foodOverrides:', e); }
            }
            
            // Best-effort save to localStorage (bypass quota crashes)
            const keys = ['fitness_profile', 'fitness_logs', 'fitness_daily', 'fitness_routines', 'fitness_templates', 'fitness_routine_plan', 'customFoods', 'foodOverrides', 'favoriteFoodIds', 'fitness_theme', 'hiddenFoodIds', 'customFoodOrder', 'pinnedFoodIds', 'gemini_api_key'];
            keys.forEach(k => {
                try { if (data[k]) localStorage.setItem(k, data[k]); } catch(e) {}
            });
            
            // If local has API key but cloud doesn't, push it to cloud
            if (!data.gemini_api_key && localStorage.getItem('gemini_api_key')) {
                saveToFirestore();
            }
            
            // Apply Theme
            const savedTheme = data.fitness_theme || 'light';
            const themeSelect = document.getElementById('theme-select');
            const currentTheme = document.body.getAttribute('data-theme') || 'light';
            if (savedTheme !== currentTheme) {
                if (savedTheme === 'dark') {
                    document.body.setAttribute('data-theme', 'dark');
                    if (themeSelect) themeSelect.value = 'dark';
                    localStorage.setItem('fitness_theme', 'dark');
                } else {
                    document.body.removeAttribute('data-theme');
                    if (themeSelect) themeSelect.value = 'light';
                    localStorage.setItem('fitness_theme', 'light');
                }
            }
            
            // Re-render UI ONLY if something actually changed from the cloud
            if (typeof recalcLogsWithFoodDB === 'function' && recalcLogsWithFoodDB(true)) {
                changed = true;
            }
            if (changed) {
                if (typeof calculateTargets === 'function') calculateTargets();
                if (typeof setupProfile === 'function') setupProfile();
                if (typeof updateDashboard === 'function') updateDashboard();
                if (typeof renderLogs === 'function') renderLogs();
                if (typeof renderWorkout === 'function') renderWorkout();
                if (typeof updateDailyData === 'function') updateDailyData();
            }
            
        } else {
            saveToFirestore();
        }
    }, (err) => {
        console.error("Error fetching data:", err);
    });
}

window.manualSync = async function() {
    if (auth.currentUser) {
        alert("正在從雲端強制拉取最新資料...");
        try {
            const doc = await db.collection('users').doc(auth.currentUser.uid).get({source: 'server'});
            if (doc.exists) {
                const data = doc.data();
                
                userProfile = (data.fitness_profile ? JSON.parse(data.fitness_profile) : null) || {
                    gender: 'male', age: 25, height: 170, weight: 70, activity: 1.375, goal: 'maintain'
                };
                logs = (data.fitness_logs ? JSON.parse(data.fitness_logs) : null) || [];
                dailyData = (data.fitness_daily ? JSON.parse(data.fitness_daily) : null) || {};
                WORKOUT_ROUTINES = (data.fitness_routines ? JSON.parse(data.fitness_routines) : null) || (typeof defaultRoutines !== 'undefined' ? defaultRoutines : {});
                window.FITNESS_TEMPLATES = (data.fitness_templates ? JSON.parse(data.fitness_templates) : null) || [];
                fitnessRoutinePlan = (data.fitness_routine_plan ? JSON.parse(data.fitness_routine_plan) : null) || { mode: 'none' };
                customFoods = (data.customFoods ? JSON.parse(data.customFoods) : null) || [];
                favoriteFoodIds = (data.favoriteFoodIds ? JSON.parse(data.favoriteFoodIds) : null) || [];
                pinnedFoodIds = (data.pinnedFoodIds ? JSON.parse(data.pinnedFoodIds) : null) || [];
                foodOverrides = (data.foodOverrides ? JSON.parse(data.foodOverrides) : null) || {};
                if (typeof applyFoodOverrides === 'function') applyFoodOverrides();
                
                const keys = ['fitness_profile', 'fitness_logs', 'fitness_daily', 'fitness_routines', 'fitness_templates', 'fitness_routine_plan', 'customFoods', 'foodOverrides', 'favoriteFoodIds', 'fitness_theme', 'hiddenFoodIds', 'customFoodOrder', 'pinnedFoodIds', 'gemini_api_key'];
                keys.forEach(k => {
                    try { if (data[k]) localStorage.setItem(k, data[k]); } catch(e) {}
                });
                if (typeof recalcLogsWithFoodDB === 'function') recalcLogsWithFoodDB(true);
                
                if (typeof calculateTargets === 'function') calculateTargets();
                if (typeof setupProfile === 'function') setupProfile();
                if (typeof updateDashboard === 'function') updateDashboard();
                if (typeof renderLogs === 'function') renderLogs();
                if (typeof renderWorkout === 'function') renderWorkout();
                if (typeof updateDailyData === 'function') updateDailyData();
                
                alert("同步完成！");
            } else {
                alert("雲端沒有您的資料。");
            }
        } catch(e) {
            console.error(e);
            alert("同步失敗：" + e.message);
        }
    } else {
        alert("請先登入！");
    }
};

// State
let isApplyingCloudData = false;

let userProfile = JSON.parse(localStorage.getItem('fitness_profile')) || {
    gender: 'male', age: 25, height: 170, weight: 70, activity: 1.375, goal: 'maintain'
};
let logs = JSON.parse(localStorage.getItem('fitness_logs')) || [];
let dailyData = JSON.parse(localStorage.getItem('fitness_daily')) || {};

// Workout Routines
let defaultRoutines = {
    1: { title: "完全休息 🎉", exercises: [] },
    2: { title: "背 ＋ 核心 ＋ 有氧", exercises: [
        { name: "單臂啞鈴划船", type: "weight", weight: 18, sets: 6, reps: '' },
        { name: "平板支撐", type: "time", weight: 0, sets: 4, reps: '1分鐘' },
        { name: "胯下擊掌", type: "cardio", weight: 0, sets: 4, reps: '50下' },
        { name: "同側提膝", type: "cardio", weight: 0, sets: 4, reps: '50下' },
        { name: "提膝下壓", type: "cardio", weight: 0, sets: 4, reps: '左右各30下' },
        { name: "開合跳 (或快速直拳)", type: "cardio", weight: 0, sets: 4, reps: '左右各30下' }
    ]},
    3: { title: "腿 ＋ 胸 ＋ 二頭", exercises: [
        { name: "高腳杯深蹲", type: "weight", weight: 18, sets: 4, reps: '' },
        { name: "地板啞鈴臥推", type: "weight", weight: 18, sets: 4, reps: '' },
        { name: "站姿啞鈴反握上拉", type: "weight", weight: 18, sets: 4, reps: '' },
        { name: "下斜伏地挺身", type: "bodyweight", weight: 0, sets: 4, reps: '' },
        { name: "集中彎舉", type: "weight", weight: 13, sets: 3, reps: '8下' }
    ]},
    4: { ref: 2 },
    5: { ref: 3 },
    6: { ref: 2 },
    0: { ref: 3 }
};
let WORKOUT_ROUTINES = JSON.parse(localStorage.getItem('fitness_routines')) || defaultRoutines;
let fitnessRoutinePlan = JSON.parse(localStorage.getItem('fitness_routine_plan')) || { mode: 'none' };

// Constants
let TARGET_CALS = 2000;
let TARGET_PRO = 120;
let TARGET_CARB = 200;
let TARGET_FAT = 65;
let TARGET_WATER = 2000;

function formatDate(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// getTodayDateStr() 改成 function，每次呼叫都算當下日期，避免跨午夜 bug
function getTodayDateStr() { return formatDate(new Date()); }
// 為了向後相容，保留一個初始化時的快照供「選擇日期」初始值使用
let selectedLogDate = getTodayDateStr();

if (!dailyData[getTodayDateStr()]) {
    dailyData[getTodayDateStr()] = { water: 0, weight: userProfile.weight || '' };
}

// // Food database is loaded from food_db.js (foodDatabase)

// Initialize 'favorites' and 'custom' categories dynamically (custom right below favorites)
foodDatabase.categories.unshift(
    { id: 'favorites', name: '❤️ 我的最愛', icon: 'fluent-emoji-flat:red-heart', color: '#ff6b6b' },
    { id: 'custom', name: '📝 自訂', icon: 'fluent-emoji-flat:memo', color: '#a29bfe' }
);

function getAssignableCategories() {
    return foodDatabase.categories.filter(c => c.id !== 'favorites');
}
window.getAssignableCategories = getAssignableCategories;

// Load Custom Foods
let customFoods = JSON.parse(localStorage.getItem('customFoods')) || [];
foodDatabase.foods = [...customFoods, ...foodDatabase.foods];

// Backup original builtin foods for restoring default
const originalBuiltinFoods = foodDatabase.foods.map(f => ({
    id: f.id,
    categoryId: f.categoryId,
    cals: f.cals,
    macros: { ...(f.macros || {}) },
    weightPerServing: f.weightPerServing
}));

// Load Food Overrides
let foodOverrides = JSON.parse(localStorage.getItem('foodOverrides')) || {};

function applyFoodOverrides() {
    if (!foodOverrides || typeof foodOverrides !== 'object') return;
    let ovUpdated = false;
    foodDatabase.foods.forEach(food => {
        if (foodOverrides[food.id]) {
            const ov = foodOverrides[food.id];
            const orig = originalBuiltinFoods.find(o => o.id === food.id);
            if (orig && orig.categoryId === 'drink' && ['egg', 'breakfast', 'store', 'cheat'].includes(ov.categoryId)) {
                ov.categoryId = 'drink';
                ovUpdated = true;
            }
            // 若內建食物的 override 仍是舊版四捨五入整數快照，升級為小數點後1位精確值
            if (orig && ov.macros &&
                Number.isInteger(ov.macros.p) && Number.isInteger(ov.macros.c) && Number.isInteger(ov.macros.f) &&
                (!Number.isInteger(orig.macros.p) || !Number.isInteger(orig.macros.c) || !Number.isInteger(orig.macros.f)) &&
                Math.abs(ov.macros.p - orig.macros.p) <= 1.2 &&
                Math.abs(ov.macros.c - orig.macros.c) <= 1.2 &&
                Math.abs(ov.macros.f - orig.macros.f) <= 1.2) {
                ov.macros = { ...orig.macros };
                if (typeof ov.cals === 'number' && Math.abs(ov.cals - orig.cals) <= 5) {
                    ov.cals = orig.cals;
                }
                ovUpdated = true;
            }
            if (typeof ov.cals === 'number') food.cals = ov.cals;
            if (ov.macros) {
                food.macros = {
                    p: typeof ov.macros.p === 'number' ? ov.macros.p : food.macros.p,
                    c: typeof ov.macros.c === 'number' ? ov.macros.c : food.macros.c,
                    f: typeof ov.macros.f === 'number' ? ov.macros.f : food.macros.f
                };
            }
            if (typeof ov.weightPerServing === 'number') {
                food.weightPerServing = ov.weightPerServing;
            }
            if (ov.categoryId) {
                food.categoryId = ov.categoryId;
            }
            if (typeof ov.name === 'string' && ov.name.trim()) {
                food.name = ov.name.trim();
            }
            if (typeof ov.note === 'string') {
                food.note = ov.note;
            }
        }
    });
    if (ovUpdated) {
        try { localStorage.setItem('foodOverrides', JSON.stringify(foodOverrides)); } catch(e) {}
    }
}
applyFoodOverrides();

function recalcLogsWithFoodDB(shouldSync = true) {
    if (!Array.isArray(logs) || logs.length === 0) return false;
    let updated = false;

    const findBestMatch = (itemName, itemCal, foodId) => {
        if (!itemName) return null;
        let baseName = itemName;
        let desc = '';
        if (itemName.includes('(')) {
            const allMatches = [...itemName.matchAll(/\(([^)]+)\)/g)];
            if (allMatches.length > 0) {
                desc = allMatches[allMatches.length - 1][1].trim();
            }
            baseName = itemName.split(' (')[0].trim();
        }
        let candidates = [];
        if (foodId) {
            candidates = foodDatabase.foods.filter(f => f.id === foodId);
        }
        if (candidates.length === 0) {
            candidates = foodDatabase.foods.filter(f => {
                const fBase = f.name.split(/\s*\(/)[0].trim();
                return fBase === baseName || f.name.trim() === baseName;
            });
        }
        if (candidates.length === 0) return null;

        let best = null;
        let bestDiff = Infinity;
        const numMatch = desc.match(/^([\d.]+)\s*(.*)$/);

        candidates.forEach(f => {
            if (!f.macros) return;
            const multis = [];
            if (numMatch) {
                const numVal = parseFloat(numMatch[1]);
                const unitStr = (numMatch[2] || '').trim().toLowerCase();
                if (!isNaN(numVal) && numVal > 0) {
                    if (unitStr === 'g' || unitStr === 'ml') {
                        if (f.name.toLowerCase().includes('100g') || f.name.toLowerCase().includes('100ml')) {
                            multis.push(numVal / 100);
                        }
                        if (f.weightPerServing) {
                            multis.push(numVal / f.weightPerServing);
                        }
                    } else {
                        multis.push(numVal);
                    }
                }
            }
            if (multis.length === 0 && f.cals > 0 && itemCal > 0) {
                multis.push(itemCal / f.cals);
            }
            multis.forEach(m => {
                const expectedCal = f.cals * m;
                const diff = Math.abs(expectedCal - (itemCal || 0));
                const tol = Math.max(3, (itemCal || 0) * 0.04);
                if (diff <= tol && diff < bestDiff) {
                    bestDiff = diff;
                    best = { food: f, multi: m };
                }
            });
        });
        return best;
    };

    logs.forEach(item => {
        // 一次性遷移：已處理過 (pv=1) 的紀錄不再重算，避免之後修改食物庫時回頭改寫歷史紀錄
        if (item.pv === 1) return;
        item.pv = 1;
        updated = true;
        if (item.subItems && item.subItems.length > 0) {
            let sumCal = 0, sumPro = 0, sumCarb = 0, sumFat = 0;
            item.subItems.forEach(sub => {
                const sBase = (sub.name || '').split(' (')[0].trim();
                const sFood = foodDatabase.foods.find(f => f.name.split(/\s*\(/)[0].trim() === sBase || f.name.includes(sBase));
                if (sFood && sub.grams) {
                    const baseW = (sFood.name.toLowerCase().includes('100g') || sFood.name.toLowerCase().includes('100ml')) ? 100 : (sFood.weightPerServing || 100);
                    const m = sub.grams / baseW;
                    if (Math.abs(sFood.cals * m - (sub.cal || 0)) <= Math.max(5, (sub.cal || 0) * 0.05)) {
                        const nCal = Math.round(sFood.cals * m * 10) / 10;
                        const nPro = Math.round(sFood.macros.p * m * 10) / 10;
                        const nCarb = Math.round(sFood.macros.c * m * 10) / 10;
                        const nFat = Math.round(sFood.macros.f * m * 10) / 10;
                        if (sub.cal !== nCal || sub.pro !== nPro || sub.carb !== nCarb || sub.fat !== nFat) {
                            sub.cal = nCal; sub.pro = nPro; sub.carb = nCarb; sub.fat = nFat;
                            updated = true;
                        }
                    }
                }
                sub.cal = Math.round((sub.cal || 0) * 10) / 10;
                sub.pro = Math.round((sub.pro || 0) * 10) / 10;
                sub.carb = Math.round((sub.carb || 0) * 10) / 10;
                sub.fat = Math.round((sub.fat || 0) * 10) / 10;
                sumCal = Math.round((sumCal + sub.cal) * 10) / 10;
                sumPro = Math.round((sumPro + sub.pro) * 10) / 10;
                sumCarb = Math.round((sumCarb + sub.carb) * 10) / 10;
                sumFat = Math.round((sumFat + sub.fat) * 10) / 10;
            });
            if (item.cal !== sumCal || item.pro !== sumPro || item.carb !== sumCarb || item.fat !== sumFat) {
                item.cal = sumCal; item.pro = sumPro; item.carb = sumCarb; item.fat = sumFat;
                updated = true;
            }
        } else {
            const match = findBestMatch(item.name, item.cal, item.foodId);
            if (match) {
                const { food, multi } = match;
                const nCal = Math.round(food.cals * multi * 10) / 10;
                const nPro = Math.round(food.macros.p * multi * 10) / 10;
                const nCarb = Math.round(food.macros.c * multi * 10) / 10;
                const nFat = Math.round(food.macros.f * multi * 10) / 10;
                if (item.cal !== nCal || item.pro !== nPro || item.carb !== nCarb || item.fat !== nFat || item.foodId !== food.id) {
                    item.cal = nCal;
                    item.pro = nPro;
                    item.carb = nCarb;
                    item.fat = nFat;
                    item.foodId = food.id;
                    updated = true;
                }
            } else {
                item.cal = Math.round((item.cal || 0) * 10) / 10;
                item.pro = Math.round((item.pro || 0) * 10) / 10;
                item.carb = Math.round((item.carb || 0) * 10) / 10;
                item.fat = Math.round((item.fat || 0) * 10) / 10;
            }
        }
    });

    if (updated) {
        try { localStorage.setItem('fitness_logs', JSON.stringify(logs)); } catch(e) {}
        if (shouldSync && typeof auth !== 'undefined' && auth.currentUser && typeof saveToFirestore === 'function') {
            saveToFirestore();
        }
    }
    return updated;
}
recalcLogsWithFoodDB(false);

// Load Favorite Foods
let favoriteFoodIds = JSON.parse(localStorage.getItem('favoriteFoodIds')) || [];

// Mock Scanner DB
const mockFoods = [
    { name: "香煎鮭魚沙拉", cal: 450, pro: 35, carb: 12, fat: 28 },
    { name: "健康糙米飯", cal: 180, pro: 4, carb: 38, fat: 1 },
    { name: "烤雞腿便當", cal: 680, pro: 32, carb: 85, fat: 22 }
];

// DOM Elements
const views = document.querySelectorAll('.view');
const navItems = document.querySelectorAll('.nav-item');

// Init
function init() {
    // Theme setup
    const savedTheme = localStorage.getItem('fitness_theme') || 'light';
    const themeSelect = document.getElementById('theme-select');
    if(savedTheme === 'dark') {
        document.body.setAttribute('data-theme', 'dark');
        if (themeSelect) themeSelect.value = 'dark';
    } else {
        if (themeSelect) themeSelect.value = 'light';
    }
    
    if (themeSelect) {
        themeSelect.addEventListener('change', (e) => {
            const selectedTheme = e.target.value;
            if(selectedTheme === 'dark') {
                document.body.setAttribute('data-theme', 'dark');
                setAndSync('fitness_theme', 'dark');
            } else {
                document.body.removeAttribute('data-theme');
                setAndSync('fitness_theme', 'light');
            }
        });
    }

    document.getElementById('date-display').innerText = new Date().toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' });
    

    calculateTargets();
    setupNavigation();
    setupProfile();
    setupDailyTracking();
    
    const savedView = sessionStorage.getItem('active_view');
    if (savedView) {
        const targetNav = Array.from(navItems).find(n => n.getAttribute('data-target') === savedView);
        if (targetNav) {
            targetNav.click();
        } else {
            updateDashboard();
        }
    } else {
        updateDashboard();
    }

    updateDailyData();
    selectLogDate(getTodayDateStr());
}

// ========================
// BMR / TDEE Helper（單一計算來源，避免多處重複）
// ========================
function calcBMR() {
    const p = userProfile;
    if (!p.weight || !p.height || !p.age) return 0;
    const constant = p.gender === 'male' ? 5 : -161;
    return (10 * p.weight) + (6.25 * p.height) - (5 * p.age) + constant;
}

function calcTDEE() {
    return calcBMR() * parseFloat(userProfile.activity || 1);
}

// 4大健身目標配置與預設值
const GOAL_CONFIGS = [
    {
        id: 'bulk',
        name: '增肌',
        icon: '💪',
        defaultPercent: 8,
        desc: '提供增肌所需的額外能量',
        defaultPro: 1.8
    },
    {
        id: 'cut',
        name: '減脂',
        icon: '🔥',
        defaultPercent: -15,
        desc: '較明確地減少體脂',
        defaultPro: 2.0
    },
    {
        id: 'maintain',
        name: '維持',
        icon: '⚖️',
        defaultPercent: 0,
        desc: '維持體重與訓練表現',
        defaultPro: 1.8
    },
    {
        id: 'recomp',
        name: '增肌同時減脂',
        icon: '🔄',
        defaultPercent: -5,
        desc: '小幅赤字，兼顧減脂與肌肉成長',
        defaultPro: 2.2
    }
];

function getGoalAdjustments() {
    const saved = (userProfile && userProfile.goalAdjustments) ? userProfile.goalAdjustments : {};
    return {
        bulk: typeof saved.bulk === 'number' ? saved.bulk : 8,
        cut: typeof saved.cut === 'number' ? saved.cut : -15,
        maintain: typeof saved.maintain === 'number' ? saved.maintain : 0,
        recomp: typeof saved.recomp === 'number' ? saved.recomp : -5,
    };
}

function getGoalAdjustmentPercent(goalId) {
    const adj = getGoalAdjustments();
    return adj[goalId] !== undefined ? adj[goalId] : 0;
}

function calculateTargets() {
    let bmr = calcBMR();
    if (!bmr) {
        TARGET_CALS = 2000; TARGET_PRO = 120; TARGET_FAT = 65; TARGET_CARB = 200; TARGET_WATER = 2000;
        return;
    }
    let tdee = calcTDEE();
    
    // 目標正規化 (相容舊版設定)
    let goalKey = userProfile.goal || 'maintain';
    if (goalKey.startsWith('bulk') || goalKey === 'gain') goalKey = 'bulk';
    else if (goalKey.startsWith('cut') || goalKey === 'lose') goalKey = 'cut';
    else if (goalKey.startsWith('recomp')) goalKey = 'recomp';
    else goalKey = 'maintain';

    const percent = getGoalAdjustmentPercent(goalKey);
    TARGET_CALS = Math.round(tdee * (1 + percent / 100));

    if (goalKey === 'cut') {
        TARGET_PRO = Math.round(userProfile.weight * 2.0);
    } else if (goalKey === 'recomp') {
        TARGET_PRO = Math.round(userProfile.weight * 2.2);
    } else {
        TARGET_PRO = Math.round(userProfile.weight * 1.8);
    }

    TARGET_FAT = Math.round(userProfile.weight * 1.0);

    // 最低安全熱量防呆 (Safety Limits)
    let minCals = (userProfile.gender === 'female') ? 1200 : 1500;
    if (TARGET_CALS < minCals) TARGET_CALS = minCals;
    
    // 自訂營養素覆蓋
    if (userProfile.customProMultiplier) {
        TARGET_PRO = Math.round(userProfile.weight * userProfile.customProMultiplier);
    }
    let remainingCals = TARGET_CALS - (TARGET_PRO * 4) - (TARGET_FAT * 9);
    TARGET_CARB = Math.max(0, Math.round(remainingCals / 4));
    TARGET_WATER = userProfile.weight * 35;
    
    if (isNaN(TARGET_CALS) || TARGET_CALS <= 0) TARGET_CALS = 2000;
    if (isNaN(TARGET_PRO) || TARGET_PRO <= 0) TARGET_PRO = 120;
    if (isNaN(TARGET_FAT) || TARGET_FAT <= 0) TARGET_FAT = 65;
    if (isNaN(TARGET_CARB) || TARGET_CARB <= 0) TARGET_CARB = 200;
    if (isNaN(TARGET_WATER) || TARGET_WATER <= 0) TARGET_WATER = 2000;

    // Update Profile UI
    const bmrEl = document.getElementById('analysis-bmr');
    if (bmrEl) bmrEl.innerText = Math.round(bmr);
    const tdeeEl = document.getElementById('analysis-tdee');
    if (tdeeEl) tdeeEl.innerText = Math.round(tdee);
    document.getElementById('water-target').innerText = TARGET_WATER;
    const ct = document.getElementById('cal-target');
    if (ct) ct.innerText = TARGET_CALS;
}

// ========================
// 碳循環 / 休息日計算 (Day Type Logic)
// ========================
function getDayType(dateStr) {
    if (!dateStr) dateStr = getTodayDateStr();
    if (dailyData[dateStr] && dailyData[dateStr].dayType) {
        return dailyData[dateStr].dayType;
    }
    // 若當天有實際訓練動作紀錄，優先視為訓練日
    if (dailyData[dateStr] && Array.isArray(dailyData[dateStr].workouts) && dailyData[dateStr].workouts.length > 0) {
        return 'training';
    }
    // 否則遵從分化訓練課表的排程判定
    if (typeof getTodayRoutineInfo === 'function') {
        const routineInfo = getTodayRoutineInfo(dateStr);
        if (routineInfo && routineInfo.isRestDay) {
            return 'rest';
        }
    }
    return 'training';
}

// 休息日熱量 %：增肌固定 0%（維持熱量），其餘目標為訓練日 % 再 -5%
function getRestDayPercent(goal) {
    let g = goal || 'maintain';
    if (g.startsWith('bulk') || g === 'gain') g = 'bulk';
    else if (g.startsWith('cut') || g === 'lose') g = 'cut';
    else if (g.startsWith('recomp')) g = 'recomp';
    else g = 'maintain';
    if (g === 'bulk') return 0;
    return getGoalAdjustmentPercent(g) - 5;
}

function getDayTargets(dateStr) {
    if (!dateStr) dateStr = getTodayDateStr();
    const type = getDayType(dateStr);
    
    // 預設為訓練日數值（遵從個人設定目標）
    const baseCals = TARGET_CALS;
    const basePro = TARGET_PRO;
    const baseFat = TARGET_FAT;
    const baseCarb = TARGET_CARB;

    if (type !== 'rest') {
        return {
            type: 'training',
            isRest: false,
            cals: baseCals,
            pro: basePro,
            fat: baseFat,
            carb: baseCarb
        };
    }

    // 休息日公式：依目標調整 % 決定，蛋白質與脂肪維持不變以保護肌肉，扣減差額全由碳水化合物減少
    const tdee = calcTDEE() || 2000;
    let restCals = Math.round(tdee * (1 + getRestDayPercent(userProfile && userProfile.goal) / 100));

    // 最低安全熱量防護 (女性 1200 / 男性 1500)
    const minCals = (userProfile && userProfile.gender === 'female') ? 1200 : 1500;
    if (restCals < minCals) restCals = minCals;

    // 休息日蛋白質 -12% (×0.88)，避免浪費；脂肪維持不變，其餘差額由碳水吸收
    const restPro = Math.round(basePro * 0.88);
    const restFat = baseFat;
    const remainingCals = restCals - (restPro * 4) - (restFat * 9);
    const restCarb = Math.max(0, Math.round(remainingCals / 4));

    return {
        type: 'rest',
        isRest: true,
        cals: restCals,
        pro: restPro,
        fat: restFat,
        carb: restCarb
    };
}

function setDayType(type, targetDate) {
    const d = targetDate || getTodayDateStr();
    if (!dailyData[d]) {
        dailyData[d] = { water: 0, weight: userProfile.weight || '' };
    }
    dailyData[d].dayType = type;
    setAndSync('fitness_daily', JSON.stringify(dailyData));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
    
    updateDashboard();
    if (typeof renderLogs === 'function') renderLogs();
    if (typeof renderDateStrip === 'function') renderDateStrip();
    if (typeof renderOverview === 'function') renderOverview();
}

function toggleCurrentDayType() {
    const current = getDayType(getTodayDateStr());
    setDayType(current === 'rest' ? 'training' : 'rest', getTodayDateStr());
}

function toggleLogDayType() {
    const current = getDayType(selectedLogDate);
    setDayType(current === 'rest' ? 'training' : 'rest', selectedLogDate);
}

function updateDayTypeUI() {
    const todayType = getDayType(getTodayDateStr());
    const btnTraining = document.getElementById('btn-day-training');
    const btnRest = document.getElementById('btn-day-rest');

    if (btnTraining && btnRest) {
        if (todayType === 'rest') {
            btnTraining.style.background = 'transparent';
            btnTraining.style.color = 'var(--text-muted)';
            btnTraining.style.boxShadow = 'none';

            btnRest.style.background = '#ff9f43';
            btnRest.style.color = '#fff';
            btnRest.style.boxShadow = '0 2px 8px rgba(255, 159, 67, 0.35)';
        } else {
            btnTraining.style.background = 'var(--accent-primary)';
            btnTraining.style.color = '#fff';
            btnTraining.style.boxShadow = '0 2px 8px rgba(29, 209, 161, 0.3)';

            btnRest.style.background = 'transparent';
            btnRest.style.color = 'var(--text-muted)';
            btnRest.style.boxShadow = 'none';
        }
    }
}

window.getDayType = getDayType;
window.getDayTargets = getDayTargets;
window.setDayType = setDayType;
window.toggleCurrentDayType = toggleCurrentDayType;
window.toggleLogDayType = toggleLogDayType;
window.updateDayTypeUI = updateDayTypeUI;

// ========================
// Workout Logic
// ========================

// Treats undefined completed as true (legacy records before the field existed)
function isWorkoutCompleted(ex) {
    return ex.completed === undefined ? true : ex.completed;
}

window.completeAllWorkouts = function() {
    if (!dailyData[selectedLogDate] || !dailyData[selectedLogDate].workouts || dailyData[selectedLogDate].workouts.length === 0) {
        alert("今日尚無訓練紀錄！");
        return;
    }
    
    const loggedWorkouts = dailyData[selectedLogDate].workouts;
    let allCompleted = loggedWorkouts.every(w => isWorkoutCompleted(w));
    
    if (allCompleted) {
        loggedWorkouts.forEach(w => w.completed = false);
    } else {
        loggedWorkouts.forEach(w => w.completed = true);
    }
    
    setAndSync('fitness_daily', JSON.stringify(dailyData));
    renderWorkout();
    if (typeof updateDashboard === 'function') updateDashboard();
};

window.toggleAllCardio = function() {
    if (!dailyData[selectedLogDate] || !dailyData[selectedLogDate].workouts || dailyData[selectedLogDate].workouts.length === 0) {
        return;
    }
    
    const loggedWorkouts = dailyData[selectedLogDate].workouts;
    const cardios = loggedWorkouts.filter(ex => ex.type === 'cardio');
    if (cardios.length === 0) return;
    
    let allLogged = cardios.every(w => isWorkoutCompleted(w));
    
    if (allLogged) {
        cardios.forEach(w => w.completed = false);
    } else {
        cardios.forEach(w => w.completed = true);
    }
    
    setAndSync('fitness_daily', JSON.stringify(dailyData));
    renderWorkout();
    if (typeof updateDashboard === 'function') updateDashboard();
};

function getExerciseCategory(exerciseName) {
    if (!exerciseName) return '';
    const cleanName = exerciseName.replace(/\s*\(.*?\)/g, '').trim();
    
    // 1. 優先直接依據動作庫 (EXERCISE_DB) 查找對應分類
    if (typeof EXERCISE_DB !== 'undefined' && Array.isArray(EXERCISE_DB)) {
        for (let cat of EXERCISE_DB) {
            const found = cat.exercises.find(e => {
                const eClean = e.name.replace(/\s*\(.*?\)/g, '').trim();
                return e.name === exerciseName || e.name === cleanName || eClean === cleanName;
            });
            if (found) {
                return cat.category.replace(/\s*\(.*?\)/g, '').replace('動作', '').trim();
            }
        }
    }
    
    // 2. 若為不在動作庫中的自訂動作，根據動作庫分類名稱對齊
    if (cleanName.includes('臥推') || cleanName.includes('夾胸') || cleanName.includes('飛鳥') && !cleanName.includes('反向')) return '胸部';
    if (cleanName.includes('引體向上') || cleanName.includes('划船') || cleanName.includes('下拉') || cleanName.includes('反向飛鳥')) return '背部';
    if (cleanName.includes('深蹲') || cleanName.includes('硬拉') || cleanName.includes('硬舉') || cleanName.includes('臀推') || cleanName.includes('橋式') || cleanName.includes('分腿蹲') || cleanName.includes('弓箭步') || cleanName.includes('保加利亞') || cleanName.includes('腿')) return '臀腿';
    if (cleanName.includes('二頭') || cleanName.includes('彎舉')) return '肱二頭肌';
    if (cleanName.includes('三頭') || cleanName.includes('法式') || cleanName.includes('臂屈伸')) return '肱三頭肌';
    if (cleanName.includes('肩袖')) return '肩袖';
    if (cleanName.includes('推舉') || cleanName.includes('平舉') || cleanName.includes('肩')) return '肩部';
    if (cleanName.includes('前臂') || cleanName.includes('背後腕彎舉')) return '前臂';
    if (cleanName.includes('小腿') || cleanName.includes('提踵')) return '小腿';
    if (cleanName.includes('捲腹') || cleanName.includes('腹') || cleanName.includes('仰臥起坐') || cleanName.includes('轉體') || cleanName.includes('抬腿')) return '腰腹';
    if (cleanName.includes('伏地挺身') || cleanName.includes('平板支撐') || cleanName.includes('死蟲') || cleanName.includes('核心') || cleanName.includes('波比')) return '徒手與核心';
    if (cleanName.includes('跑步機') || cleanName.includes('橢圓機') || cleanName.includes('飛輪') || cleanName.includes('划船機') || cleanName.includes('散步') || cleanName.includes('走路')) return '器材有氧';
    if (cleanName.includes('開合跳') || cleanName.includes('提膝') || cleanName.includes('擊掌') || cleanName.includes('有氧')) return '居家有氧';

    return '';
}
window.getExerciseCategory = getExerciseCategory;

// ─── renderWorkout HTML Helpers ──────────────────────────────────────────────

function buildEmptyStateHTML(selectedLogDate) {
    if (typeof getTodayRoutineInfo === 'function') {
        const routineInfo = getTodayRoutineInfo(selectedLogDate);
        if (routineInfo && routineInfo.template) {
            return `
                <div style="background:rgba(255,107,129,0.1);border:1px solid var(--accent-primary);border-radius:16px;padding:24px;margin-bottom:24px;">
                    <div style="color:var(--accent-primary);font-size:14px;font-weight:bold;margin-bottom:8px;">✨ 今日分化訓練目標</div>
                    <h3 style="margin-bottom:16px;font-size:20px;">${routineInfo.template.title}</h3>
                    <button class="btn-primary" style="width:100%;padding:14px;border-radius:12px;font-weight:bold;font-size:16px;" onclick="applyTemplate(${routineInfo.idx})">
                        <i class="fa-solid fa-bolt" style="margin-right:8px;"></i> 一鍵套用課表
                    </button>
                </div>`;
        }
        if (routineInfo && routineInfo.isRestDay) {
            return `
                <div class="card" style="text-align:center;padding:40px 20px;">
                    <div style="font-size:40px;margin-bottom:16px;">☕</div>
                    <h3 style="margin-bottom:8px;color:var(--accent-primary);">今日為休息日</h3>
                    <p style="color:var(--text-muted);font-size:14px;margin-bottom:24px;">好好休息，讓肌肉恢復生長！</p>
                    <button class="btn-secondary" style="padding:12px 24px;border-radius:12px;font-weight:bold;" onclick="openTemplateSelector()">
                        <i class="fa-solid fa-folder-open" style="margin-right:8px;"></i> 還是想練？選擇範本
                    </button>
                </div>`;
        }
    }
    return `
        <div class="card" style="text-align:center;padding:40px 20px;">
            <div style="font-size:40px;margin-bottom:16px;">💪</div>
            <h3 style="margin-bottom:8px;">尚未加入動作</h3>
            <p style="color:var(--text-muted);font-size:14px;margin-bottom:24px;">從範本庫選用，或自己新增動作吧！</p>
            <button class="btn-primary" style="padding:12px 24px;border-radius:12px;font-weight:bold;" onclick="openTemplateSelector()">
                <i class="fa-solid fa-folder-open" style="margin-right:8px;"></i> 選擇範本
            </button>
        </div>`;
}

function buildExerciseItemHTML(ex) {
    const isCompleted = isWorkoutCompleted(ex);
    const checkColor = isCompleted ? 'var(--accent-secondary)' : 'var(--card-border)';
    const checkStyle = isCompleted ? 'solid' : 'regular';
    const statusColor = isCompleted ? 'var(--accent-secondary)' : 'var(--text-muted)';
    const icon = ex.type === 'time' ? 'fa-stopwatch' : 'fa-dumbbell';
    const cat = getExerciseCategory(ex.name);
    const catHtml = cat ? ` <span style="font-size:13px;font-weight:normal;color:var(--text-muted);">(${cat})</span>` : '';
    const repsUnit = (!isNaN(ex.reps) && String(ex.reps).trim() !== '') ? '次' : '';
    const weightStr = ex.weight > 0 ? ex.weight + 'kg, ' : '';
    const safeName = String(ex.name || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

    const totalSets = Math.min(12, Math.max(0, parseInt(ex.sets) || 0));
    let partialHint = '';
    if (totalSets > 0 && !isCompleted && Array.isArray(ex.completedSets)) {
        const doneCount = ex.completedSets.slice(0, totalSets).filter(Boolean).length;
        if (doneCount > 0) {
            partialHint = ` <span style="color:var(--accent-primary);font-weight:600;">· 已做 ${doneCount}/${totalSets}組</span>`;
        }
    }

    return `
        <div class="card log-item" data-name="${ex.name}" style="display:flex;align-items:center;justify-content:space-between;padding:16px;margin-bottom:12px;">
            <div class="drag-handle" style="padding-right:12px;color:var(--text-muted);opacity:0.5;cursor:grab;font-size:18px;">
                <i class="fa-solid fa-grip-lines"></i>
            </div>
            <div style="display:flex;align-items:center;gap:16px;flex:1;cursor:pointer;min-width:0;" onclick="openWorkoutModal('${safeName}')">
                <div style="width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,0.05);display:flex;align-items:center;justify-content:center;font-size:18px;color:var(--text-main);flex-shrink:0;">
                    <i class="fa-solid ${icon}"></i>
                </div>
                <div style="flex:1;min-width:0;">
                    <div style="font-weight:500;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${ex.name}${catHtml}</div>
                    <div style="font-size:12px;color:${statusColor};margin-top:4px;">
                        ${isCompleted ? '<i class="fa-solid fa-check"></i> ' : '目標: '}${weightStr}${ex.sets}組, ${ex.reps}${repsUnit}${partialHint}
                    </div>
                </div>
            </div>
            <div style="font-size:28px;color:${checkColor};padding:8px 0 8px 16px;cursor:pointer;" onclick="toggleWorkoutCheck('${safeName}')">
                <i class="fa-${checkStyle} fa-circle-check"></i>
            </div>
        </div>`;
}

function buildCardioSectionHTML(cardios) {
    const allCardioCompleted = cardios.every(ex => ex.completed !== false);
    const headerCheckColor = allCardioCompleted ? 'var(--accent-secondary)' : 'var(--card-border)';
    const headerCheckStyle = allCardioCompleted ? 'solid' : 'regular';

    const itemsHtml = cardios.map(ex => {
        const isCompleted = isWorkoutCompleted(ex);
        const checkColor = isCompleted ? 'var(--accent-secondary)' : 'var(--card-border)';
        const checkStyle = isCompleted ? 'solid' : 'regular';
        const statusColor = isCompleted ? 'var(--accent-secondary)' : 'var(--text-muted)';
        const cat = getExerciseCategory(ex.name);
        const catHtml = cat ? ` <span style="font-weight:normal;color:var(--text-muted);">(${cat})</span>` : '';
        const repsUnit = (!isNaN(ex.reps) && String(ex.reps).trim() !== '') ? '次' : '';

        return `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid var(--card-border);">
                <div style="display:flex;align-items:center;gap:12px;flex:1;cursor:pointer;" onclick="event.stopPropagation();openWorkoutModal('${ex.name}')">
                    <div style="width:28px;height:28px;border-radius:8px;background:rgba(255,255,255,0.05);display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--text-main);">
                        <i class="fa-solid fa-person-running"></i>
                    </div>
                    <div>
                        <div style="font-weight:500;font-size:14px;">${ex.name}${catHtml}</div>
                        <div style="font-size:10px;color:${statusColor};margin-top:4px;">
                            ${isCompleted ? '<i class="fa-solid fa-check"></i> ' : ''}${ex.sets}組 ${ex.reps}${repsUnit}
                        </div>
                    </div>
                </div>
                <div style="font-size:24px;color:${checkColor};cursor:pointer;padding:4px;" onclick="event.stopPropagation();toggleWorkoutCheck('${ex.name}')">
                    <i class="fa-${checkStyle} fa-circle-check"></i>
                </div>
            </div>`;
    }).join('');

    return `
        <div class="card log-item" style="padding:16px;margin-bottom:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;cursor:pointer;" onclick="toggleAllCardio()">
                <div style="display:flex;align-items:center;gap:12px;">
                    <div style="width:32px;height:32px;border-radius:10px;background:rgba(255,107,129,0.1);color:#ff6b81;display:flex;align-items:center;justify-content:center;font-size:16px;">
                        <i class="fa-solid fa-heart-pulse"></i>
                    </div>
                    <h4 style="margin:0;font-size:16px;font-weight:600;">有氧運動</h4>
                </div>
                <div style="font-size:24px;color:${headerCheckColor};">
                    <i class="fa-${headerCheckStyle} fa-circle-check"></i>
                </div>
            </div>
            ${itemsHtml}
        </div>`;
}

// ─── renderWorkout ────────────────────────────────────────────────────────────

function renderWorkout() {
    const container = document.getElementById('workout-list-container');
    if (!container) return;

    if (typeof checkAndAutoApplyRoutine === 'function') {
        checkAndAutoApplyRoutine(selectedLogDate);
    }

    // 渲染上次同課表註記提醒
    if (typeof renderPrevNoteAlert === 'function') {
        renderPrevNoteAlert(selectedLogDate);
    }

    const d = new Date(selectedLogDate);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dt = String(d.getDate()).padStart(2, '0');

    const titleEl = document.getElementById('workout-main-title');
    if (titleEl) titleEl.innerText = `運動課表 (${m}/${dt})`;

    const dailyDataEntry = dailyData[selectedLogDate] || {};
    const loggedWorkouts = dailyDataEntry.workouts || [];

    // ── Update Daily Workout Note ─────────────────────────────────────────────
    const noteEl = document.getElementById('workout-daily-note');
    if (noteEl && document.activeElement !== noteEl) {
        noteEl.value = dailyDataEntry.workoutNote || '';
        if (typeof adjustNoteHeight === 'function') {
            adjustNoteHeight(noteEl);
            setTimeout(() => adjustNoteHeight(noteEl), 60);
            setTimeout(() => adjustNoteHeight(noteEl), 250);
        }
    }

    // ── Empty state ──────────────────────────────────────────────────────────
    if (loggedWorkouts.length === 0) {
        // 注意：不在這裡強制隱藏 btn-prev-note-toggle，
        // renderPrevNoteAlert（已在上方呼叫）負責控制它的顯示狀態
        container.innerHTML = buildEmptyStateHTML(selectedLogDate);
        const wrapper = document.getElementById('workout-header-wrapper');
        if (wrapper) wrapper.style.display = 'none';
        renderDateStrip();
        return;
    }

    // ── Build workout list ───────────────────────────────────────────────────
    const nonCardio = loggedWorkouts.filter(ex => ex.type !== 'cardio');
    const cardios   = loggedWorkouts.filter(ex => ex.type === 'cardio');

    let html = `<div id="workout-sortable-list">${nonCardio.map(buildExerciseItemHTML).join('')}</div>`;
    if (cardios.length > 0) html += buildCardioSectionHTML(cardios);

    container.innerHTML = html;

    // ── Header (完成狀態列與時間) ───────────────────────────────────────────────────
    const completeAllWrapper = document.getElementById('workout-header-wrapper');
    const routineNameSpan = document.getElementById('current-routine-name');
    if (completeAllWrapper) completeAllWrapper.style.display = 'flex';
    if (routineNameSpan) routineNameSpan.innerText = dailyData[selectedLogDate]?.routineName || '';

    const durationText = document.getElementById('workout-duration-text');
    const bt = dailyData[selectedLogDate]?.burnedTime || 0;
    if (durationText) {
        durationText.innerText = bt > 0 ? `${bt} 分鐘` : '記錄時間';
    }

    const completeAllText = document.getElementById('complete-all-text');
    const completeAllIcon = document.getElementById('complete-all-icon');
    if (completeAllText && completeAllIcon) {
        const btn = completeAllText.parentElement;
        btn.style.display = 'flex';

        const allCompleted = loggedWorkouts.length > 0 && loggedWorkouts.every(w => isWorkoutCompleted(w));
        const isToday = (selectedLogDate === getTodayDateStr());

        if (allCompleted) {
            completeAllText.innerText = isToday ? '今日已完成' : '已完成';
            completeAllIcon.className = 'fa-solid fa-circle-check';
            btn.style.background = 'var(--accent-primary)';
            btn.style.color = 'var(--bg-main)';
        } else {
            completeAllText.innerText = isToday ? '今日未完成' : '未完成';
            completeAllIcon.className = 'fa-regular fa-circle-check';
            btn.style.background = 'rgba(255, 107, 129, 0.1)';
            btn.style.color = '#ff6b81';
        }
    }

    // ── Drag-to-sort ──────────────────────────────────────────────────────────
    if (window.workoutSortable) window.workoutSortable.destroy();
    const sortContainer = document.getElementById('workout-sortable-list');
    if (sortContainer) {
        window.workoutSortable = new Sortable(sortContainer, {
            animation: 150,
            delay: 100,
            delayOnTouchOnly: true,
            handle: '.drag-handle',
            onEnd(evt) {
                if (!dailyData[selectedLogDate]?.workouts) return;
                const allW     = dailyData[selectedLogDate].workouts;
                const nonCards = allW.filter(w => w.type !== 'cardio');
                const cards    = allW.filter(w => w.type === 'cardio');
                const itemEls  = Array.from(sortContainer.querySelectorAll('.log-item'));
                const reordered = itemEls
                    .map(el => nonCards.find(w => w.name === el.dataset.name))
                    .filter(Boolean);
                dailyData[selectedLogDate].workouts = reordered.concat(cards);
                setAndSync('fitness_daily', JSON.stringify(dailyData));
                renderWorkout();
            }
        });
    }
    renderDateStrip();
}


let workoutNoteCloudTimer = null;

function syncWorkoutNoteToCloud() {
    if (workoutNoteCloudTimer) {
        clearTimeout(workoutNoteCloudTimer);
        workoutNoteCloudTimer = null;
    }
    const statusEl = document.getElementById('workout-note-status');
    if (auth && auth.currentUser) {
        if (statusEl) {
            statusEl.innerHTML = '<i class="fa-solid fa-cloud-arrow-up" style="font-size: 10px; color: var(--text-muted);"></i> 同步中...';
            statusEl.style.color = 'var(--text-muted)';
            statusEl.style.opacity = '1';
        }
        saveToFirestore().then(() => {
            if (statusEl) {
                statusEl.innerHTML = '<i class="fa-solid fa-check" style="color: var(--accent-primary);"></i> 已儲存';
                setTimeout(() => {
                    if (statusEl) statusEl.style.opacity = '0';
                }, 1200);
            }
        }).catch(err => {
            console.error("Cloud sync failed:", err);
            if (statusEl) {
                statusEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation" style="color: #ff6b6b;"></i> 同步失敗';
            }
        });
    } else {
        if (statusEl) {
            statusEl.innerHTML = '<i class="fa-solid fa-check" style="color: var(--accent-primary);"></i> 已儲存';
            setTimeout(() => {
                if (statusEl) statusEl.style.opacity = '0';
            }, 1200);
        }
    }
}
window.syncWorkoutNoteToCloud = syncWorkoutNoteToCloud;

function handleWorkoutNoteBlur() {
    if (workoutNoteCloudTimer) {
        syncWorkoutNoteToCloud();
    }
}
window.handleWorkoutNoteBlur = handleWorkoutNoteBlur;

function handleWorkoutNoteInput(val) {
    if (!dailyData[selectedLogDate]) {
        dailyData[selectedLogDate] = { water: 0, weight: userProfile.weight || 70, burned: 0, burnedTime: 0, workouts: [] };
    }
    dailyData[selectedLogDate].workoutNote = val;
    
    // 1. 本地即時防丟：直接寫入 localStorage（零網路流量、極速存檔，保障不掉字）
    try {
        localStorage.setItem('fitness_daily', JSON.stringify(dailyData));
        localStorage.setItem('pending_sync_time', Date.now().toString());
    } catch(e) {
        console.warn('localStorage setItem failed:', e);
    }
    
    const statusEl = document.getElementById('workout-note-status');
    if (statusEl) {
        statusEl.innerHTML = '<i class="fa-solid fa-pen" style="font-size: 9px; color: var(--text-muted); opacity: 0.7;"></i> 編輯中';
        statusEl.style.color = 'var(--text-muted)';
        statusEl.style.opacity = '0.7';
    }
    
    // 2. 雲端同步防抖（拉長至 1500ms，輸入停頓或失焦時才觸發整包 Firestore 上傳）
    if (workoutNoteCloudTimer) clearTimeout(workoutNoteCloudTimer);
    workoutNoteCloudTimer = setTimeout(() => {
        syncWorkoutNoteToCloud();
    }, 1500);
}
window.handleWorkoutNoteInput = handleWorkoutNoteInput;

function adjustNoteHeight(el) {
    if (!el) return;
    el.style.height = 'auto';
    // 依據內容 scrollHeight 自然撐高，外加緩衝，並設 min-height 為 80px
    const targetHeight = Math.max(80, (el.scrollHeight || 0) + 4);
    el.style.height = targetHeight + 'px';
}
window.adjustNoteHeight = adjustNoteHeight;

function resetWorkoutNoteToExercises() {
    const dailyDataEntry = dailyData[selectedLogDate] || {};
    const loggedWorkouts = dailyDataEntry.workouts || [];
    if (loggedWorkouts.length === 0) {
        alert('今日課表尚無動作可帶入');
        return;
    }
    const noteEl = document.getElementById('workout-daily-note');
    if (noteEl && noteEl.value.trim().length > 0) {
        if (!confirm('是否將註記內容替換為今日動作與目標清單？\n（目前已寫的備忘將被覆蓋）')) {
            return;
        }
    }
    const defaultText = (typeof window.buildWorkoutsTargetNotesText === 'function')
        ? window.buildWorkoutsTargetNotesText(loggedWorkouts)
        : loggedWorkouts.map(w => `${w.name}：`).join('\n');
    if (noteEl) {
        noteEl.value = defaultText;
        adjustNoteHeight(noteEl);
    }
    handleWorkoutNoteInput(defaultText);
    syncWorkoutNoteToCloud();
}
window.resetWorkoutNoteToExercises = resetWorkoutNoteToExercises;

function toggleWorkoutCheck(name) {
    if (!dailyData[selectedLogDate] || !dailyData[selectedLogDate].workouts) return;
    
    let workouts = dailyData[selectedLogDate].workouts;
    const existingIdx = workouts.findIndex(w => w.name === name);
    
    if (existingIdx >= 0) {
        const w = workouts[existingIdx];
        const nextVal = w.completed === undefined ? false : !w.completed;
        w.completed = nextVal;
        const totalSets = Math.min(12, Math.max(0, parseInt(w.sets) || 0));
        if (totalSets > 0) {
            w.completedSets = Array(totalSets).fill(nextVal);
        }
        
        setAndSync('fitness_daily', JSON.stringify(dailyData));
        renderWorkout();
        if (typeof updateDashboard === 'function') updateDashboard();
    }
}

window.toggleWorkoutSet = function(name, setIdx) {
    if (!dailyData[selectedLogDate] || !dailyData[selectedLogDate].workouts) return;
    const workouts = dailyData[selectedLogDate].workouts;
    const w = workouts.find(item => item.name === name);
    if (!w) return;

    const totalSets = Math.min(12, Math.max(1, parseInt(w.sets) || 1));
    const wasCompleted = isWorkoutCompleted(w);
    if (!Array.isArray(w.completedSets) || w.completedSets.length !== totalSets) {
        const old = Array.isArray(w.completedSets) ? w.completedSets : [];
        w.completedSets = Array.from({ length: totalSets }, (_, idx) => (idx < old.length ? Boolean(old[idx]) : wasCompleted));
    }

    const nextSetDone = !w.completedSets[setIdx];
    w.completedSets[setIdx] = nextSetDone;
    const doneCount = w.completedSets.filter(Boolean).length;
    w.completed = (doneCount === totalSets);

    setAndSync('fitness_daily', JSON.stringify(dailyData));
    renderWorkout();
    renderWorkoutModalSetsTracker(name);
    if (typeof updateDashboard === 'function') updateDashboard();

    // 剛勾選完成某組時：在計時條標記進度並重設休息秒數待命（由使用者點開始再倒數）
    if (nextSetDone && typeof prepareRestTimerForSet === 'function') {
        prepareRestTimerForSet(name, setIdx + 1, totalSets, doneCount);
    }
};

function renderWorkoutModalSetsTracker(name) {
    const container = document.getElementById('workout-sets-tracker-container');
    const listEl = document.getElementById('workout-modal-sets-list');
    const progressEl = document.getElementById('workout-sets-progress-text');
    if (!container || !listEl) return;

    const entry = dailyData[selectedLogDate];
    const logged = entry && Array.isArray(entry.workouts)
        ? entry.workouts.find(w => w.name === name)
        : null;

    const totalSets = logged ? Math.min(12, Math.max(0, parseInt(logged.sets) || 0)) : 0;
    if (!logged || totalSets <= 0) {
        container.style.display = 'none';
        return;
    }

    const isCompleted = isWorkoutCompleted(logged);
    const safeName = String(logged.name || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    let doneCount = 0;
    const btns = [];
    for (let i = 0; i < totalSets; i++) {
        const setDone = Array.isArray(logged.completedSets) ? Boolean(logged.completedSets[i]) : isCompleted;
        if (setDone) doneCount++;
        btns.push(
            `<button type="button" class="workout-set-btn${setDone ? ' done' : ''}" onclick="toggleWorkoutSet('${safeName}', ${i})">${setDone ? '<i class="fa-solid fa-check" style="font-size:10px;"></i>' : ''}第${i + 1}組</button>`
        );
    }

    listEl.innerHTML = btns.join('');
    if (progressEl) {
        progressEl.innerText = `${doneCount}/${totalSets} 組`;
        progressEl.style.color = doneCount === totalSets ? 'var(--accent-primary)' : 'var(--text-muted)';
    }
    container.style.display = 'block';
}

function buildExerciseGuideHTML(info) {
    if (!info) return '';
    const secStr = (info.secondaryMuscles && info.secondaryMuscles.length > 0)
        ? info.secondaryMuscles.join('、')
        : '無';
    const stepsHTML = (info.instructions || []).map((step, i) => `
        <div style="display: flex; gap: 8px; margin-bottom: 6px; align-items: flex-start;">
            <span style="flex-shrink: 0; width: 18px; height: 18px; border-radius: 50%; background: rgba(29, 209, 161, 0.15); color: var(--accent-primary); font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; margin-top: 2px;">${i + 1}</span>
            <span style="color: var(--text-main); font-size: 13px; line-height: 1.5;">${step}</span>
        </div>
    `).join('');

    return `
        <div style="display: flex; flex-direction: column; gap: 8px;">
            ${info.enName ? `<div style="font-size: 12px; color: var(--text-muted); margin-top: -2px;">${info.enName}${info.equipment ? ` ・ ${info.equipment}` : ''}</div>` : ''}
            <div style="display: grid; grid-template-columns: 1fr; gap: 6px; padding: 10px 12px; background: var(--bg-main); border-radius: 10px; border: 1px solid var(--card-border);">
                <div style="font-size: 13px;">
                    <span style="color: var(--text-muted);">主要肌群：</span>
                    <strong style="color: var(--accent-primary);">${info.target || '—'}</strong>
                </div>
                <div style="font-size: 13px;">
                    <span style="color: var(--text-muted);">協同肌群：</span>
                    <span style="color: var(--text-main);">${secStr}</span>
                </div>
            </div>
            <div style="margin-top: 2px;">
                <div style="font-size: 12px; font-weight: 600; color: var(--text-muted); margin-bottom: 6px;">動作要領</div>
                ${stepsHTML}
            </div>
        </div>
    `;
}

window.toggleWorkoutGuidePanel = function() {
    const panel = document.getElementById('workout-guide-panel');
    const btn = document.getElementById('btn-toggle-workout-guide');
    if (!panel) return;
    const isOpening = panel.style.display === 'none';
    panel.style.display = isOpening ? 'block' : 'none';
    if (btn) {
        btn.style.background = isOpening ? 'var(--accent-primary)' : 'rgba(29, 209, 161, 0.1)';
        btn.style.color = isOpening ? '#fff' : 'var(--accent-primary)';
    }
};

window.showExerciseGuide = function(name) {
    const info = typeof getExerciseInfo === 'function' ? getExerciseInfo(name) : null;
    if (!info) return;
    const title = document.getElementById('info-modal-title');
    const content = document.getElementById('info-modal-content');
    if (!title || !content) return;
    title.innerHTML = `<i class="fa-solid fa-dumbbell" style="color: var(--accent-primary); margin-right: 8px;"></i>${info.name}`;
    content.innerHTML = buildExerciseGuideHTML(info);
    document.getElementById('info-modal').classList.remove('hidden');
};

function openWorkoutModal(name) {
    document.getElementById('workout-index-val').value = 0; // dummy value
    document.getElementById('workout-name-val').value = name;
    document.getElementById('workout-modal-title').innerText = name;
    
    document.getElementById('workout-modal-title').style.display = 'block';
    document.getElementById('workout-custom-name-container').style.display = 'none';
    document.getElementById('workout-custom-type-container').style.display = 'none';
    
    const dailyDataEntry = dailyData[selectedLogDate] || {};
    const loggedWorkouts = dailyDataEntry.workouts || [];
    const logged = loggedWorkouts.find(w => w.name === name);
    
    const btnDelete = document.getElementById('btn-delete-workout');
    if (logged) {
        btnDelete.style.display = 'block';
        btnDelete.onclick = function() { deleteWorkoutRecord(name); };
    } else {
        btnDelete.style.display = 'none';
    }
    
    document.getElementById('workout-weight-val').value = logged ? logged.weight : '';
    document.getElementById('workout-sets-val').value = logged ? logged.sets : '';
    document.getElementById('workout-reps-val').value = logged ? logged.reps : '';
    
    let exType = logged ? logged.type : 'weight';
    if (!exType && logged && logged.weight === 0) {
        exType = 'cardio';
    }
    
    if (exType === 'cardio' || exType === 'bodyweight' || exType === 'time') {
        document.getElementById('workout-weight-container').style.display = 'none';
    } else {
        document.getElementById('workout-weight-container').style.display = 'block';
    }
    
    const lastRecordEl = document.getElementById('workout-modal-last-record');
    let lastRecord = null;
    let daysToCheck = 30;
    let curD = new Date(selectedLogDate);
    for (let i=1; i<=daysToCheck; i++) {
        curD.setDate(curD.getDate() - 1);
        let checkDateStr = curD.toLocaleDateString('en-CA');
        if (dailyData[checkDateStr] && dailyData[checkDateStr].workouts) {
            let found = dailyData[checkDateStr].workouts.find(w => w.name === name);
            if (found) {
                lastRecord = found;
                break;
            }
        }
    }
    
    if (lastRecord) {
        lastRecordEl.innerText = `上次紀錄: ${lastRecord.weight > 0 ? lastRecord.weight + 'kg, ' : ''}${lastRecord.sets}組, ${lastRecord.reps}`;
        lastRecordEl.style.display = 'block';
    } else {
        lastRecordEl.style.display = 'none';
    }
    
    const btnSave = document.getElementById('btn-save-workout');
    btnSave.innerText = '儲存';

    const guideBtn = document.getElementById('btn-toggle-workout-guide');
    const guidePanel = document.getElementById('workout-guide-panel');
    const exInfo = typeof getExerciseInfo === 'function' ? getExerciseInfo(name) : null;
    if (guideBtn && guidePanel) {
        guidePanel.style.display = 'none';
        guideBtn.style.background = 'rgba(29, 209, 161, 0.1)';
        guideBtn.style.color = 'var(--accent-primary)';
        if (exInfo) {
            guideBtn.style.display = 'inline-flex';
            guidePanel.innerHTML = buildExerciseGuideHTML(exInfo);
        } else {
            guideBtn.style.display = 'none';
            guidePanel.innerHTML = '';
        }
    }

    renderWorkoutModalSetsTracker(name);
    
    document.getElementById('workout-setup-modal').style.display = 'flex';
}

function confirmWorkoutEdit() {
    let name = document.getElementById('workout-name-val').value;
    const idx = parseInt(document.getElementById('workout-index-val').value);
    
    const weight = parseFloat(document.getElementById('workout-weight-val').value) || 0;
    const sets = parseInt(document.getElementById('workout-sets-val').value) || 0;
    const reps = document.getElementById('workout-reps-val').value.trim();
    
    if (idx === -1) {
        name = document.getElementById('workout-custom-name-val').value.trim();
        if (!name) {
            alert("請輸入動作名稱");
            return;
        }
    }
    
    if (!dailyData[selectedLogDate]) {
        dailyData[selectedLogDate] = { water: 0, weight: userProfile.weight || 70, burned: 0, burnedTime: 0 };
    }
    if (!dailyData[selectedLogDate].workouts) {
        dailyData[selectedLogDate].workouts = [];
    }
    dailyData[selectedLogDate].manualCleared = false;
    
    let workouts = dailyData[selectedLogDate].workouts;
    const existingIdx = workouts.findIndex(w => w.name === name);
    
    if (existingIdx >= 0) {
        workouts[existingIdx] = { ...workouts[existingIdx], name: name, weight: weight, sets: sets, reps: reps };
    } else {
        const customType = document.getElementById('workout-custom-type-val').value || 'weight';
        workouts.push({ name: name, type: customType, weight: weight, sets: sets, reps: reps, completed: true });
    }
    
    setAndSync('fitness_daily', JSON.stringify(dailyData));
    renderWorkout();
    
    closeWorkoutModal();
}

function deleteWorkoutRecord(name) {
    if (confirm(`確定要將「${name}」從今日課表中刪除嗎？`)) {
        if (dailyData[selectedLogDate] && dailyData[selectedLogDate].workouts) {
            dailyData[selectedLogDate].workouts = dailyData[selectedLogDate].workouts.filter(w => w.name !== name);
            setAndSync('fitness_daily', JSON.stringify(dailyData));
            renderWorkout();
        }
    }

    closeWorkoutModal();
}



function closeWorkoutModal() {
    document.getElementById('workout-setup-modal').style.display = 'none';
}

// ─── Workout Rest Timer & Session Timer ───────────────────────────────────────
const restTimerState = {
    defaultSec: parseInt(localStorage.getItem('rest_timer_default_sec')) || 90,
    totalSec: parseInt(localStorage.getItem('rest_timer_default_sec')) || 90,
    remainingSec: parseInt(localStorage.getItem('rest_timer_default_sec')) || 90,
    endTime: null,
    running: false,
    ringing: false,
    minimized: false,
    contextLabel: '',
    intervalId: null,
    alarmIntervalId: null
};

let restTimerAudioCtx = null;

function unlockRestTimerAudio() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!restTimerAudioCtx) restTimerAudioCtx = new AudioCtx();
        if (restTimerAudioCtx.state === 'suspended') {
            restTimerAudioCtx.resume();
        }
    } catch (e) {}
}

function formatTimerMMSS(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function formatDurationHMS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function playRestTimerBeep() {
    try {
        unlockRestTimerAudio();
        if (!restTimerAudioCtx) return;
        const ctx = restTimerAudioCtx;
        [0, 0.2, 0.4].forEach(offset => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime + offset);
            gain.gain.setValueAtTime(0.22, ctx.currentTime + offset);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.15);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + offset);
            osc.stop(ctx.currentTime + offset + 0.16);
        });
    } catch (e) {}
    if (navigator.vibrate) {
        try { navigator.vibrate([250, 100, 250]); } catch (e) {}
    }
}

function startRestAlarmLoop() {
    stopRestAlarm();
    restTimerState.ringing = true;
    playRestTimerBeep();
    restTimerState.alarmIntervalId = setInterval(() => {
        if (!restTimerState.ringing) {
            stopRestAlarm();
            return;
        }
        playRestTimerBeep();
    }, 1400);
    updateRestTimerUI();
}

function stopRestAlarm() {
    restTimerState.ringing = false;
    if (restTimerState.alarmIntervalId) {
        clearInterval(restTimerState.alarmIntervalId);
        restTimerState.alarmIntervalId = null;
    }
}

function updateRestTimerUI() {
    const bar = document.getElementById('rest-timer-bar');
    const expanded = document.getElementById('rest-timer-expanded');
    const mini = document.getElementById('rest-timer-mini');
    const disp = document.getElementById('rest-timer-display');
    const miniDisp = document.getElementById('mini-rest-display');
    const miniHint = document.getElementById('mini-set-hint');
    const fill = document.getElementById('rest-timer-progress-fill');
    const toggleBtn = document.getElementById('btn-rest-toggle');
    const miniToggleBtn = document.getElementById('btn-mini-rest-toggle');
    const label = document.getElementById('rest-timer-label');

    if (bar) bar.classList.toggle('minimized', restTimerState.minimized);
    if (expanded) expanded.style.display = restTimerState.minimized ? 'none' : 'block';
    if (mini) mini.style.display = restTimerState.minimized ? 'flex' : 'none';

    const timeStr = formatTimerMMSS(restTimerState.remainingSec);
    const timeColor = restTimerState.ringing ? '#ff4757' : (restTimerState.remainingSec <= 0 ? 'var(--accent-primary)' : 'var(--text-main)');
    if (disp) {
        disp.innerText = timeStr;
        disp.style.color = timeColor;
    }
    if (miniDisp) {
        miniDisp.innerText = timeStr;
        miniDisp.style.color = timeColor;
    }
    if (miniHint) {
        miniHint.innerText = restTimerState.ringing ? '時間到！' : (restTimerState.contextLabel || '');
        miniHint.style.color = restTimerState.ringing ? '#ff4757' : 'var(--text-muted)';
    }
    if (fill) {
        const pct = restTimerState.totalSec > 0 ? Math.max(0, Math.min(100, (restTimerState.remainingSec / restTimerState.totalSec) * 100)) : 0;
        fill.style.width = `${pct}%`;
        fill.style.background = restTimerState.ringing ? '#ff4757' : 'var(--accent-primary)';
    }
    const btnText = restTimerState.ringing ? '停止響鈴' : (restTimerState.running ? '暫停' : '開始');
    [toggleBtn, miniToggleBtn].forEach(b => {
        if (!b) return;
        b.classList.toggle('ringing', restTimerState.ringing);
        b.classList.toggle('primary', !restTimerState.ringing);
        b.innerText = btnText;
    });
    if (label) {
        if (restTimerState.ringing) {
            label.innerText = '時間到！點擊停止響鈴';
            label.style.color = '#ff4757';
        } else if (restTimerState.running) {
            label.innerText = restTimerState.contextLabel ? `休息中 · ${restTimerState.contextLabel}` : '休息倒數中...';
            label.style.color = 'var(--accent-primary)';
        } else {
            label.innerText = restTimerState.contextLabel || '組間休息計時';
            label.style.color = 'var(--text-main)';
        }
    }
    document.querySelectorAll('.rest-preset-btn').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.getAttribute('data-sec')) === restTimerState.defaultSec);
    });
}

function stopRestTimerInterval() {
    if (restTimerState.intervalId) {
        clearInterval(restTimerState.intervalId);
        restTimerState.intervalId = null;
    }
}

function tickRestTimer() {
    if (!restTimerState.running || !restTimerState.endTime) return;
    const left = (restTimerState.endTime - Date.now()) / 1000;
    if (left <= 0) {
        restTimerState.remainingSec = 0;
        restTimerState.running = false;
        restTimerState.endTime = null;
        stopRestTimerInterval();
        startRestAlarmLoop();
    } else {
        restTimerState.remainingSec = left;
        updateRestTimerUI();
    }
}

window.prepareRestTimerForSet = function(exName, setNum, totalSets, doneCount) {
    stopRestAlarm();
    stopRestTimerInterval();
    restTimerState.running = false;
    restTimerState.endTime = null;
    restTimerState.totalSec = restTimerState.defaultSec;
    restTimerState.remainingSec = restTimerState.defaultSec;
    restTimerState.contextLabel = doneCount >= totalSets
        ? `${exName} 已完成全部 ${totalSets} 組`
        : `${exName} 第 ${setNum}/${totalSets} 組完成`;

    const bar = document.getElementById('rest-timer-bar');
    if (bar && bar.style.display === 'none') {
        bar.style.display = 'block';
    }
    updateRestTimerUI();
    updateSessionTimerUI();
};

window.toggleRestTimerBar = function() {
    const bar = document.getElementById('rest-timer-bar');
    if (!bar) return;
    const isHidden = bar.style.display === 'none';
    if (isHidden) {
        restTimerState.minimized = false;
        bar.style.display = 'block';
        updateRestTimerUI();
        updateSessionTimerUI();
    } else {
        bar.style.display = 'none';
    }
};

window.toggleRestTimerMinimize = function() {
    restTimerState.minimized = !restTimerState.minimized;
    updateRestTimerUI();
    updateSessionTimerUI();
};

window.closeRestTimerBar = function() {
    stopRestAlarm();
    stopRestTimerInterval();
    restTimerState.running = false;
    restTimerState.endTime = null;
    restTimerState.minimized = false;
    restTimerState.contextLabel = '';
    const bar = document.getElementById('rest-timer-bar');
    if (bar) bar.style.display = 'none';
};

// 只切換目標秒數，不自動開始，等點擊「開始」再倒數
window.selectRestTimerPreset = function(seconds) {
    const sec = Math.max(5, parseInt(seconds) || restTimerState.defaultSec);
    stopRestAlarm();
    stopRestTimerInterval();
    restTimerState.defaultSec = sec;
    restTimerState.totalSec = sec;
    restTimerState.remainingSec = sec;
    restTimerState.running = false;
    restTimerState.endTime = null;
    if (restTimerState.contextLabel && restTimerState.contextLabel.includes('已完成全部')) {
        restTimerState.contextLabel = '';
    }
    try { localStorage.setItem('rest_timer_default_sec', String(sec)); } catch (e) {}
    updateRestTimerUI();
};

window.toggleRestTimerRunning = function() {
    unlockRestTimerAudio();
    if (restTimerState.ringing) {
        stopRestAlarm();
        restTimerState.totalSec = restTimerState.defaultSec;
        restTimerState.remainingSec = restTimerState.defaultSec;
        restTimerState.contextLabel = '';
        updateRestTimerUI();
        return;
    }
    if (restTimerState.running) {
        tickRestTimer();
        restTimerState.running = false;
        restTimerState.endTime = null;
        stopRestTimerInterval();
        updateRestTimerUI();
    } else {
        if (restTimerState.remainingSec <= 0) {
            restTimerState.totalSec = restTimerState.defaultSec;
            restTimerState.remainingSec = restTimerState.defaultSec;
        }
        restTimerState.running = true;
        restTimerState.endTime = Date.now() + restTimerState.remainingSec * 1000;
        stopRestTimerInterval();
        restTimerState.intervalId = setInterval(tickRestTimer, 200);
        updateRestTimerUI();
    }
};

window.adjustRestTimer = function(deltaSec) {
    stopRestAlarm();
    const next = Math.max(5, Math.ceil(restTimerState.remainingSec) + deltaSec);
    restTimerState.remainingSec = next;
    if (next > restTimerState.totalSec) restTimerState.totalSec = next;
    if (restTimerState.running) {
        restTimerState.endTime = Date.now() + next * 1000;
    }
    updateRestTimerUI();
};

window.resetRestTimer = function() {
    stopRestAlarm();
    stopRestTimerInterval();
    restTimerState.running = false;
    restTimerState.endTime = null;
    restTimerState.contextLabel = '';
    restTimerState.totalSec = restTimerState.defaultSec;
    restTimerState.remainingSec = restTimerState.defaultSec;
    updateRestTimerUI();
};

// ─── Workout Session Timer (Start / Pause / Resume / End) ─────────────────────
let sessionTimerIntervalId = null;

function getSessionState() {
    try {
        const raw = localStorage.getItem('workout_session_state');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.firstStartTs) return parsed;
        }
        // 相容舊版單一 timestamp
        const legacy = parseInt(localStorage.getItem('workout_session_start_ts'));
        if (!isNaN(legacy) && legacy > 0) {
            const migrated = { firstStartTs: legacy, startTs: legacy, accumulatedMs: 0, paused: false };
            localStorage.setItem('workout_session_state', JSON.stringify(migrated));
            localStorage.removeItem('workout_session_start_ts');
            return migrated;
        }
    } catch (e) {}
    return null;
}

function saveSessionState(state) {
    try {
        if (state) localStorage.setItem('workout_session_state', JSON.stringify(state));
        else {
            localStorage.removeItem('workout_session_state');
            localStorage.removeItem('workout_session_start_ts');
        }
    } catch (e) {}
}

function getSessionElapsedMs(state) {
    if (!state) return 0;
    const base = state.accumulatedMs || 0;
    if (state.paused || !state.startTs) return base;
    return base + Math.max(0, Date.now() - state.startTs);
}

function formatClockHHMM(ts) {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function updateSessionTimerUI() {
    const state = getSessionState();
    const disp = document.getElementById('session-timer-display');
    const btn = document.getElementById('btn-session-toggle');
    const pauseBtn = document.getElementById('btn-session-pause');
    const dot = document.getElementById('session-status-dot');
    const info = document.getElementById('session-start-info');
    const topIconBtn = document.getElementById('btn-open-rest-timer');
    const miniWrap = document.getElementById('mini-session-wrap');
    const miniDot = document.getElementById('mini-session-dot');
    const miniDisp = document.getElementById('mini-session-display');

    if (state) {
        const elapsedSec = getSessionElapsedMs(state) / 1000;
        const durStr = formatDurationHMS(elapsedSec);
        if (disp) {
            disp.innerText = durStr;
            disp.style.color = state.paused ? '#f59e0b' : 'var(--accent-primary)';
        }
        if (pauseBtn) {
            pauseBtn.style.display = 'inline-block';
            pauseBtn.innerText = state.paused ? '繼續' : '暫停';
            pauseBtn.style.color = state.paused ? 'var(--accent-primary)' : 'var(--text-main)';
        }
        if (btn) {
            btn.innerText = '結束';
            btn.style.background = 'rgba(255, 71, 87, 0.14)';
            btn.style.borderColor = 'rgba(255, 71, 87, 0.45)';
            btn.style.color = '#ff4757';
        }
        if (dot) {
            dot.style.background = state.paused ? '#f59e0b' : 'var(--accent-primary)';
            dot.style.opacity = '1';
        }
        if (info) {
            info.innerText = state.paused
                ? `${formatClockHHMM(state.firstStartTs)} 開始 · 已暫停`
                : `${formatClockHHMM(state.firstStartTs)} 開始`;
            info.style.display = 'block';
        }
        if (topIconBtn) {
            topIconBtn.style.color = state.paused ? '#f59e0b' : '#ff9f43';
        }
        if (miniWrap) miniWrap.style.display = 'inline-flex';
        if (miniDot) miniDot.style.background = state.paused ? '#f59e0b' : 'var(--accent-primary)';
        if (miniDisp) miniDisp.innerText = durStr;
    } else {
        if (disp) {
            disp.innerText = '00:00';
            disp.style.color = 'var(--text-main)';
        }
        if (pauseBtn) pauseBtn.style.display = 'none';
        if (btn) {
            btn.innerText = '開始運動';
            btn.style.background = 'rgba(16, 185, 129, 0.12)';
            btn.style.borderColor = 'rgba(16, 185, 129, 0.4)';
            btn.style.color = 'var(--accent-primary)';
        }
        if (dot) {
            dot.style.background = 'var(--text-muted)';
            dot.style.opacity = '0.4';
        }
        if (info) info.style.display = 'none';
        if (topIconBtn) topIconBtn.style.color = 'var(--accent-primary)';
        if (miniWrap) miniWrap.style.display = 'none';
    }
}

function ensureSessionTimerLoop() {
    if (sessionTimerIntervalId) clearInterval(sessionTimerIntervalId);
    const state = getSessionState();
    if (state && !state.paused) {
        sessionTimerIntervalId = setInterval(updateSessionTimerUI, 1000);
    } else {
        sessionTimerIntervalId = null;
    }
    updateSessionTimerUI();
}

window.pauseResumeWorkoutSession = function() {
    const state = getSessionState();
    if (!state) return;
    if (state.paused) {
        state.paused = false;
        state.startTs = Date.now();
    } else {
        state.accumulatedMs = getSessionElapsedMs(state);
        state.startTs = null;
        state.paused = true;
    }
    saveSessionState(state);
    ensureSessionTimerLoop();
};

window.toggleWorkoutSessionTimer = function() {
    const state = getSessionState();
    if (!state) {
        const now = Date.now();
        saveSessionState({ firstStartTs: now, startTs: now, accumulatedMs: 0, paused: false });
        ensureSessionTimerLoop();
    } else {
        const endTs = Date.now();
        const totalMs = getSessionElapsedMs(state);
        const elapsedMin = Math.max(1, Math.round(totalMs / 60000));
        const startStr = formatClockHHMM(state.firstStartTs);
        const endStr = formatClockHHMM(endTs);
        const shouldSave = confirm(`本次運動時間：${startStr} ~ ${endStr}（實際計時 ${elapsedMin} 分鐘）\n\n是否將 ${elapsedMin} 分鐘寫入今日運動時長？`);
        saveSessionState(null);
        ensureSessionTimerLoop();
        if (shouldSave) {
            const targetDate = (typeof selectedLogDate !== 'undefined' && selectedLogDate) || getTodayDateStr();
            if (!dailyData[targetDate]) {
                dailyData[targetDate] = { water: 0, weight: userProfile.weight || 70, burned: 0, burnedTime: 0 };
            }
            dailyData[targetDate].burnedTime = elapsedMin;
            setAndSync('fitness_daily', JSON.stringify(dailyData));
            if (typeof triggerAutoSync === 'function') triggerAutoSync();
            if (targetDate === getTodayDateStr() && typeof updateDailyData === 'function') updateDailyData();
            if (typeof renderWorkout === 'function') renderWorkout();
        }
    }
};

ensureSessionTimerLoop();

function openAddExerciseModal() {
    document.getElementById('workout-index-val').value = -1;
    document.getElementById('workout-name-val').value = '';
    
    // Show custom fields, hide title
    document.getElementById('workout-modal-title').style.display = 'none';
    document.getElementById('workout-custom-name-container').style.display = 'block';
    document.getElementById('workout-custom-type-container').style.display = 'block';
    
    document.getElementById('workout-custom-name-val').value = '';
    document.getElementById('workout-custom-type-val').value = 'weight';
    toggleWorkoutModalType();
    
    document.getElementById('workout-weight-val').value = '';
    document.getElementById('workout-sets-val').value = '';
    document.getElementById('workout-reps-val').value = '';
    
    document.getElementById('workout-modal-last-record').style.display = 'none';
    document.getElementById('btn-delete-workout').style.display = 'none';
    document.getElementById('btn-save-workout').innerText = '完成打卡';
    const guideBtn = document.getElementById('btn-toggle-workout-guide');
    const guidePanel = document.getElementById('workout-guide-panel');
    const setsTracker = document.getElementById('workout-sets-tracker-container');
    if (guideBtn) guideBtn.style.display = 'none';
    if (guidePanel) guidePanel.style.display = 'none';
    if (setsTracker) setsTracker.style.display = 'none';
    
    document.getElementById('workout-setup-modal').style.display = 'flex';
}

function toggleWorkoutModalType() {
    const type = document.getElementById('workout-custom-type-val').value;
    if (type === 'cardio') {
        document.getElementById('workout-weight-container').style.display = 'none';
    } else {
        document.getElementById('workout-weight-container').style.display = 'block';
    }
}



// Navigation
function setupNavigation() {
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = item.getAttribute('data-target');
            sessionStorage.setItem('active_view', targetId);
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');
            
            views.forEach(view => {
                view.classList.remove('active');
                if (view.id === targetId) view.classList.add('active');
            });
            
            if (targetId === 'view-dashboard') updateDashboard();
            if (targetId === 'view-overview') renderOverview();
            if (targetId === 'view-workout') renderWorkout();
        });
    });
}

function openScanner() {
    closeFoodDB();
    navItems.forEach(nav => nav.classList.remove('active'));
    views.forEach(view => view.classList.remove('active'));
    document.getElementById('view-scanner').classList.add('active');
    
    // Check API Key
    let geminiApiKey = localStorage.getItem('gemini_api_key') || '';
    if (!geminiApiKey) {
        document.getElementById('api-key-setup').style.display = 'block';
        document.getElementById('scanner-main-content').style.display = 'none';
    } else {
        document.getElementById('api-key-setup').style.display = 'none';
        document.getElementById('scanner-main-content').style.display = 'block';
        document.getElementById('gemini-api-key').value = geminiApiKey;
    }
    
    // Reset scanner UI
    resetScanner();
}

function closeScanner() {
    resetScanner();
    document.querySelector('[data-target="view-dashboard"]').click();
}

let currentPreviewFile = null;

function handleFileSelectForPreview(input) {
    if (input.files && input.files[0]) {
        const file = input.files[0];
        currentPreviewFile = file;
        
        const reader = new FileReader();
        reader.onload = function(e) {
            const previewImg = document.getElementById('image-preview');
            if (previewImg) {
                previewImg.src = e.target.result;
                previewImg.style.display = 'block';
            }
            const cameraIcon = document.getElementById('camera-icon');
            if (cameraIcon) cameraIcon.style.display = 'none';
            const btnCamera = document.getElementById('btn-camera');
            if (btnCamera) btnCamera.style.display = 'none';
            const btnGallery = document.getElementById('btn-gallery');
            if (btnGallery) btnGallery.style.display = 'none';
            const previewContainer = document.getElementById('scan-preview-container');
            if (previewContainer) previewContainer.style.display = 'block';
        };
        reader.readAsDataURL(file);
    }
}

function cancelScanPreview() {
    currentPreviewFile = null;
    const previewContainer = document.getElementById('scan-preview-container');
    if (previewContainer) previewContainer.style.display = 'none';
    const btnCamera = document.getElementById('btn-camera');
    if (btnCamera) btnCamera.style.display = 'block';
    const btnGallery = document.getElementById('btn-gallery');
    if (btnGallery) btnGallery.style.display = 'block';
    const fileInput = document.getElementById('file-input');
    if (fileInput) fileInput.value = '';
    const previewImg = document.getElementById('image-preview');
    if (previewImg) {
        previewImg.src = '';
        previewImg.style.display = 'none';
    }
    const cameraIcon = document.getElementById('camera-icon');
    if (cameraIcon) cameraIcon.style.display = 'block';
}

function startScanFromPreview() {
    if (!currentPreviewFile) return;
    
    const previewContainer = document.getElementById('scan-preview-container');
    if (previewContainer) previewContainer.style.display = 'none';
    
    // Create a mock input object to pass to callGeminiVisionAPI to minimize refactoring
    const mockInput = {
        files: [currentPreviewFile]
    };
    
    callGeminiVisionAPI(mockInput);
}

function showToast(message) {
    let toast = document.getElementById('toast-notification');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toast-notification';
        toast.style.position = 'fixed';
        toast.style.bottom = '80px';
        toast.style.left = '50%';
        toast.style.transform = 'translateX(-50%)';
        toast.style.backgroundColor = 'var(--card-bg)';
        toast.style.color = 'var(--text-main)';
        toast.style.padding = '12px 24px';
        toast.style.borderRadius = '24px';
        toast.style.boxShadow = '0 4px 12px rgba(0,0,0,0.2)';
        toast.style.zIndex = '9999';
        toast.style.fontSize = '14px';
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s ease';
        toast.style.border = '1px solid var(--card-border)';
        toast.style.whiteSpace = 'nowrap';
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.opacity = '1';
    
    if (toast.timeoutId) clearTimeout(toast.timeoutId);
    toast.timeoutId = setTimeout(() => {
        toast.style.opacity = '0';
    }, 2500);
}

let currentScanItems = [];
let scannerAbortController = null;
let progressInterval = null;

function saveGeminiKey() {
    const key = document.getElementById('gemini-api-key').value.trim();
    if (key) {
        setAndSync('gemini_api_key', key);
        alert("API Key 已儲存！");
        openScanner(); // refresh UI
    } else {
        alert("請輸入有效的 API Key！");
    }
}

async function callGeminiVisionAPI(input) {
    if (input.files && input.files[0]) {
        const file = input.files[0];
        const reader = new FileReader();
        
        reader.onload = async function(e) {
            document.getElementById('camera-icon').style.display = 'none';
            const imgPreview = document.getElementById('image-preview');
            imgPreview.src = e.target.result;
            imgPreview.style.display = 'block';
            
            document.getElementById('btn-camera').style.display = 'none';
            const progContainer = document.getElementById('scan-progress-container');
            const progBar = document.getElementById('scan-progress-bar');
            const progText = document.getElementById('scan-progress-text');
            
            progContainer.style.display = 'block';
            progBar.style.width = '0%';
            progText.innerText = '0%';
            
            let progress = 0;
            if (progressInterval) clearInterval(progressInterval);
            progressInterval = setInterval(() => {
                progress += Math.random() * 8 + 4; // Add 4-12%
                if (progress > 95) progress = 95;
                progText.innerText = Math.floor(progress) + '%';
                progBar.style.width = progress + '%';
            }, 500);
            
            const img = new Image();
            img.onload = async function() {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                const MAX = 800;
                if (width > height) {
                    if (width > MAX) { height *= MAX / width; width = MAX; }
                } else {
                    if (height > MAX) { width *= MAX / height; height = MAX; }
                }
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                
                const base64String = canvas.toDataURL('image/jpeg', 0.7).split(',')[1];
                const apiKey = localStorage.getItem('gemini_api_key');
                
                const modelsToTry = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
                let data = null;
            let success = false;
            let lastError = null;
            let errorLog = [];
            
            if (scannerAbortController) scannerAbortController.abort();
            scannerAbortController = new AbortController();
            
            for (const model of modelsToTry) {
                try {
                    let retryCount = 0;
                    const maxRetries = 2;
                    let response;
                    
                    while (retryCount <= maxRetries) {
                        if (!scannerAbortController) {
                            throw new DOMException('Scan aborted by user.', 'AbortError');
                        }
                        const fetchPromise = fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            signal: scannerAbortController.signal,
                            body: JSON.stringify({
                                generationConfig: {
                                    response_mime_type: "application/json",
                                    temperature: 0.2,
                                    response_schema: {
                                        type: "OBJECT",
                                        properties: {
                                            reasoning: { type: "STRING" },
                                            meal_name: { type: "STRING" },
                                            items: {
                                                type: "ARRAY",
                                                items: {
                                                    type: "OBJECT",
                                                    properties: {
                                                        name: { type: "STRING" },
                                                        grams: { type: "INTEGER" },
                                                        cal: { type: "INTEGER" },
                                                        pro: { type: "NUMBER" },
                                                        carb: { type: "NUMBER" },
                                                        fat: { type: "NUMBER" }
                                                    },
                                                    required: ["name", "grams", "cal", "pro", "carb", "fat"]
                                                }
                                            }
                                        },
                                        required: ["reasoning", "meal_name", "items"]
                                    }
                                },
                                contents: [{
                                    parts: [
                                        { text: "你是一位專業營養師。請分析這張照片。\n\n⚠️重要指示：\n1. 為了確保高精準度，請先觀察圖片特徵（例如：是否有湯汁、麵條形狀、肉類種類），然後再判斷是什麼食物。若是一碗有湯的麵食，絕對不能辨識成乾拌麵或抄手。\n2. 估算各項食材的克數(grams)，務必使用台灣常見名稱(如米干)，並根據衛福部資料庫計算，絕對禁止低估熱量！\n3. 如果照片是「營養標示」，請直接精準讀取標籤上的大卡、蛋白質、碳水與脂肪數值，並依據包裝總份量算出整份的數值。\n\n以嚴格的 JSON 物件格式回傳，不要 markdown 語法。請務必將推論過程寫在 'reasoning' 欄位中。格式：\n{ \"reasoning\": \"先說明你觀察到的食物特徵與推論過程\", \"meal_name\": \"2-5字的總名稱\", \"items\": [ { \"name\": \"標準食物名\", \"grams\": 數字, \"cal\": 數字, \"pro\": 數字, \"carb\": 數字, \"fat\": 數字 } ] }" },
                                        { inline_data: { mime_type: file.type, data: base64String } }
                                    ]
                                }]
                            })
                        });
                        
                        const timeoutPromise = new Promise((_, reject) => {
                            setTimeout(() => reject(new Error('Timeout: API response took too long')), 25000);
                        });
                        
                        response = await Promise.race([fetchPromise, timeoutPromise]);
                        
                        data = await response.json();
                        
                        // If there is an error, check if it's a retryable error (like High Demand or 503/429)
                        if (data.error) {
                            const errMsg = data.error.message.toLowerCase();
                            if (retryCount < maxRetries && (errMsg.includes('high demand') || errMsg.includes('too many requests') || errMsg.includes('quota'))) {
                                retryCount++;
                                console.warn(`Model ${model} high demand, retrying (${retryCount}/${maxRetries})...`);
                                await new Promise(r => setTimeout(r, 1500 * retryCount)); // Exponential backoff: 1.5s, 3s
                                continue;
                            }
                            throw new Error(data.error.message);
                        }
                        
                        break; // Success, break retry loop
                    }
                    
                    success = true;
                    window.lastSuccessfulModel = model + (retryCount > 0 ? ` (after ${retryCount} retries)` : ''); // Store the successful model
                    window.modelErrorLog = errorLog;
                    break; // break the model loop if successful
                } catch (err) {
                    lastError = err;
                    errorLog.push(`${model}: ${err.message}`);
                    console.warn(`Model ${model} failed:`, err.message);
                    // Continue to next model if it's a server error or not found
                }
            }
            
            try {
                if (!success) {
                    throw lastError;
                }
                
                let jsonText = data.candidates[0].content.parts[0].text;
                const match = jsonText.match(/\{[\s\S]*\}/);
                if (match) {
                    jsonText = match[0];
                } else {
                    jsonText = jsonText.replace(/```json/g, '').replace(/```/g, '').trim();
                }
                
                const aiResults = JSON.parse(jsonText);
                
                document.getElementById('scan-meal-name').value = aiResults.meal_name || 'AI 智慧組合餐';
                
                // Add model indicator to the result UI
                let indicator = document.getElementById('model-indicator');
                if (!indicator) {
                    indicator = document.createElement('div');
                    indicator.id = 'model-indicator';
                    indicator.style.fontSize = '10px';
                    indicator.style.color = 'var(--text-muted)';
                    indicator.style.textAlign = 'right';
                    indicator.style.marginTop = '4px';
                    document.getElementById('scan-result').insertBefore(indicator, document.getElementById('scan-checklist'));
                }
                
                let debugText = '';
                if (window.modelErrorLog && window.modelErrorLog.length > 0) {
                    debugText = `<br><span style="color: #ef4444; font-size: 8px;">Errors: ${window.modelErrorLog.join(', ')}</span>`;
                }
                indicator.innerHTML = `Powered by ${window.lastSuccessfulModel}${debugText}`;
                
                const itemsArray = Array.isArray(aiResults.items) ? aiResults.items : (Array.isArray(aiResults) ? aiResults : []);
                
                currentScanItems = itemsArray.map(item => {
                    // Grounding: Use local food database for 100% accurate macro calculations if matched
                    const dbMatch = foodDatabase.foods.find(f => f.name.includes(item.name) || item.name.includes(f.name.split(' (')[0]));
                    if (dbMatch && item.grams) {
                        const matchGrams = dbMatch.name.match(/\b(\d+)g\)/);
                        if (matchGrams && matchGrams[1]) {
                            const stdGrams = parseInt(matchGrams[1]);
                            const ratio = item.grams / stdGrams;
                            item.cal = Math.round(dbMatch.cals * ratio);
                            item.pro = Math.round(dbMatch.macros.p * ratio * 10) / 10;
                            item.carb = Math.round(dbMatch.macros.c * ratio * 10) / 10;
                            item.fat = Math.round(dbMatch.macros.f * ratio * 10) / 10;
                        }
                    }

                    return {
                        id: 'ai_' + Date.now() + Math.random(),
                        name: item.name,
                        grams: item.grams,
                        cal: item.cal,
                        pro: item.pro,
                        carb: item.carb,
                        fat: item.fat,
                        checked: true
                    };
                });
                
                renderScanChecklist();
                
                clearInterval(progressInterval);
                progText.innerText = '100%';
                progBar.style.width = '100%';
                
                setTimeout(() => {
                    progContainer.style.display = 'none';
                    document.getElementById('scan-result').classList.remove('hidden');
                    document.getElementById('scan-result').scrollIntoView({ behavior: 'smooth' });
                }, 400);
                
            } catch (err) {
                if (err.name === 'AbortError') {
                    console.log('Scan aborted by user.');
                    return;
                }
                if (progressInterval) clearInterval(progressInterval);
                progContainer.style.display = 'none';
                showToast('辨識失敗：' + err.message);
                document.getElementById('btn-camera').style.display = 'block';
            }
            };
            img.src = e.target.result;
        }
        reader.readAsDataURL(file);
    }
}

function renderScanChecklist() {
    const list = document.getElementById('scan-checklist');
    
    // Render global controls
    const globalControls = document.getElementById('scan-global-controls');
    if (globalControls && currentScanItems.length > 0) {
        let totalBaseGrams = currentScanItems.reduce((sum, item) => sum + (item.baseGrams || 100), 0);
        let totalCurrentGrams = currentScanItems.reduce((sum, item) => sum + (item.grams || 0), 0);
        let globalServings = Math.round((totalCurrentGrams / totalBaseGrams) * 10) / 10;
        
        globalControls.style.display = 'block';
        globalControls.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span style="font-size: 14px; font-weight: 600;">整體份量微調</span>
                <div style="display: flex; gap: 8px;">
                    <div style="display: flex; align-items: center; background: var(--bg-main); border: 1px solid var(--card-border); border-radius: 6px; padding: 2px 8px;">
                        <input type="number" id="scan-global-grams-input" inputmode="numeric" value="${Math.round(totalCurrentGrams)}" min="1" max="9999" oninput="applyGlobalGrams(this.value, 'input')" style="width: 50px; background: transparent; border: none; color: var(--text-main); font-size: 14px; text-align: center; outline: none;">
                        <span style="color: var(--text-muted); font-size: 12px; margin-left: 2px;">g</span>
                    </div>
                    <div style="display: flex; align-items: center; background: var(--bg-main); border: 1px solid var(--card-border); border-radius: 6px; padding: 2px 8px;">
                        <input type="number" id="scan-global-servings-input" inputmode="decimal" value="${globalServings}" min="0.1" max="99" step="0.1" oninput="applyGlobalServings(this.value)" style="width: 40px; background: transparent; border: none; color: var(--text-main); font-size: 14px; text-align: center; outline: none;">
                        <span style="color: var(--text-muted); font-size: 12px; margin-left: 2px;">份</span>
                    </div>
                </div>
            </div>
            <input type="range" id="scan-global-slider" value="${Math.round(totalCurrentGrams)}" min="1" max="${Math.max(totalBaseGrams, totalCurrentGrams)}" oninput="applyGlobalGrams(this.value, 'slider')" style="width: 100%; accent-color: var(--accent-primary);">
        `;
    } else if (globalControls) {
        globalControls.style.display = 'none';
    }

    list.innerHTML = currentScanItems.map((item, index) => {
        return `
        <div style="display: flex; align-items: center; justify-content: space-between; background: var(--card-bg); padding: 12px; border-radius: 8px; border: 1px solid var(--card-border);">
            <div style="display: flex; align-items: flex-start; gap: 12px; flex: 1;">
                <input type="checkbox" id="scan-chk-${index}" ${item.checked ? 'checked' : ''} onchange="toggleScanItem(${index})" style="width: 20px; height: 20px; accent-color: var(--accent-primary); margin-top: 2px;">
                <div style="flex: 1;">
                    <label for="scan-chk-${index}" style="font-weight: 600; display: block; cursor: pointer;">${item.name || '未知項目'}</label>
                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 6px;">
                        約 <span id="scan-grams-text-${index}">${item.grams || 0}</span>g
                    </div>
                </div>
            </div>
            <div style="text-align: right;">
                <div style="font-weight: 600; color: var(--text-main);"><span id="scan-cal-${index}">${Math.round((item.cal || 0) * 10) / 10}</span> <span style="color: var(--text-muted); font-size: 12px; font-weight: 400;">kcal</span></div>
                <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px; display: flex; gap: 8px; justify-content: flex-end; align-items: center;">
                    <span><span style="color: #f59e0b;">碳</span> <span id="scan-carb-${index}">${Math.round((item.carb || 0) * 10) / 10}</span>g</span>
                    <span><span style="color: #38bdf8;">蛋</span> <span id="scan-pro-${index}">${Math.round((item.pro || 0) * 10) / 10}</span>g</span>
                    <span><span style="color: #a855f7;">脂</span> <span id="scan-fat-${index}">${Math.round((item.fat || 0) * 10) / 10}</span>g</span>
                </div>
            </div>
        </div>
        `;
    }).join('');
}

function toggleScanItem(index) {
    currentScanItems[index].checked = !currentScanItems[index].checked;
}

function updateScanItemGrams(index, newGrams, source) {
    const item = currentScanItems[index];
    const grams = parseFloat(newGrams) || 0;
    if (grams <= 0) return;
    
    if (!item.baseGrams) {
        item.baseGrams = item.grams || 100;
        item.baseCal = item.cal || 0;
        item.basePro = item.pro || 0;
        item.baseCarb = item.carb || 0;
        item.baseFat = item.fat || 0;
    }
    
    const ratio = grams / item.baseGrams;
    
    item.grams = grams;
    item.cal = Math.round((item.baseCal * ratio) * 10) / 10;
    item.pro = Math.round((item.basePro * ratio) * 10) / 10;
    item.carb = Math.round((item.baseCarb * ratio) * 10) / 10;
    item.fat = Math.round((item.baseFat * ratio) * 10) / 10;
    
    const calEl = document.getElementById(`scan-cal-${index}`);
    if (calEl) calEl.innerText = item.cal;
    const proEl = document.getElementById(`scan-pro-${index}`);
    if (proEl) proEl.innerText = item.pro;
    const carbEl = document.getElementById(`scan-carb-${index}`);
    if (carbEl) carbEl.innerText = item.carb;
    const fatEl = document.getElementById(`scan-fat-${index}`);
    if (fatEl) fatEl.innerText = item.fat;
    
    const gramsTextEl = document.getElementById(`scan-grams-text-${index}`);
    if (gramsTextEl) gramsTextEl.innerText = Math.round(item.grams);
}

function applyGlobalServings(servings) {
    const multiplier = parseFloat(servings) || 1;
    if (multiplier <= 0) return;
    
    // Update global grams input and slider
    const totalBaseGrams = currentScanItems.reduce((sum, item) => sum + (item.baseGrams || 100), 0);
    const newTotalGrams = Math.round(totalBaseGrams * multiplier);
    
    const gramsInput = document.getElementById('scan-global-grams-input');
    if (gramsInput) gramsInput.value = newTotalGrams;
    
    const slider = document.getElementById('scan-global-slider');
    if (slider) {
        if (newTotalGrams > parseFloat(slider.max)) slider.max = newTotalGrams;
        slider.value = newTotalGrams;
    }
    
    currentScanItems.forEach((item, index) => {
        const baseGrams = item.baseGrams || 100;
        const newGrams = Math.round(baseGrams * multiplier);
        updateScanItemGrams(index, newGrams, 'global');
    });
}

function applyGlobalGrams(grams, source) {
    const newTotalGrams = parseFloat(grams) || 0;
    if (newTotalGrams <= 0) return;
    
    const totalBaseGrams = currentScanItems.reduce((sum, item) => sum + (item.baseGrams || 100), 0);
    const multiplier = newTotalGrams / totalBaseGrams;
    
    // Sync other global inputs
    if (source === 'slider') {
        const inputEl = document.getElementById('scan-global-grams-input');
        if (inputEl) inputEl.value = newTotalGrams;
    } else if (source === 'input') {
        const sliderEl = document.getElementById('scan-global-slider');
        if (sliderEl) {
            if (newTotalGrams > parseFloat(sliderEl.max)) sliderEl.max = newTotalGrams;
            sliderEl.value = newTotalGrams;
        }
    }
    
    const servingsEl = document.getElementById('scan-global-servings-input');
    if (servingsEl) servingsEl.value = Math.round(multiplier * 10) / 10;
    
    currentScanItems.forEach((item, index) => {
        const baseGrams = item.baseGrams || 100;
        const newGrams = Math.round(baseGrams * multiplier);
        updateScanItemGrams(index, newGrams, 'global');
    });
}

function resetScanner() {
    if (scannerAbortController) {
        scannerAbortController.abort();
        scannerAbortController = null;
        showToast('已取消辨識');
    }
    if (progressInterval) {
        clearInterval(progressInterval);
        progressInterval = null;
    }
    document.getElementById('scan-progress-container').style.display = 'none';
    
    const fileInput = document.getElementById('file-input');
    if(fileInput) fileInput.value = '';
    
    document.getElementById('image-preview').src = '';
    document.getElementById('image-preview').style.display = 'none';
    document.getElementById('camera-icon').style.display = 'block';
    document.getElementById('scan-result').classList.add('hidden');
    document.getElementById('btn-camera').style.display = 'block';
    const btnGallery = document.getElementById('btn-gallery');
    if (btnGallery) btnGallery.style.display = 'block';
    
    const mealNameInput = document.getElementById('scan-meal-name');
    if(mealNameInput) mealNameInput.value = '';
    
    const list = document.getElementById('scan-checklist');
    if (list) list.innerHTML = '';
    
    currentScanItems = [];
    
    const previewContainer = document.getElementById('scan-preview-container');
    if (previewContainer) {
        previewContainer.style.display = 'none';
    }
    currentPreviewFile = null;
}

function confirmScanResults() {
    try {
        const selectedItems = currentScanItems.filter(item => item.checked);
        if(selectedItems.length === 0) {
            alert("請至少勾選一項食物！");
            return;
        }
        
        const mealType = document.getElementById('scan-meal-type').value;
        const now = new Date();
        const mealNameInput = document.getElementById('scan-meal-name').value.trim();
        const groupName = mealNameInput || 'AI 智慧組合餐';

        const totalCal = selectedItems.reduce((sum, item) => sum + item.cal, 0);
        const totalPro = selectedItems.reduce((sum, item) => sum + (item.pro || 0), 0);
        const totalCarb = selectedItems.reduce((sum, item) => sum + (item.carb || 0), 0);
        const totalFat = selectedItems.reduce((sum, item) => sum + (item.fat || 0), 0);
        
        const newLog = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            date: getTodayDateStr(),
            time: now.toTimeString().substring(0,5),
            meal: mealType,
            name: groupName,
            cal: Math.round(totalCal),
            pro: Math.round(totalPro * 10) / 10,
            carb: Math.round(totalCarb * 10) / 10,
            fat: Math.round(totalFat * 10) / 10,
            subItems: selectedItems
        };
        
        logs.unshift(newLog);
        setAndSync('fitness_logs', JSON.stringify(logs));
        
        // Update UI and close
        renderLogs();
        if (typeof updateDashboard === 'function') updateDashboard();
        
        alert(`成功將 ${selectedItems.length} 項食物打包加入紀錄！`);
        
        closeScanner();
        
        // Ensure Dashboard is visible
        const dashboardBtn = document.querySelector('[data-target="view-dashboard"]');
        if (dashboardBtn) dashboardBtn.click();
        
        resetScanner();
        
    } catch (e) {
        alert("確認時發生錯誤: " + e.message);
        console.error(e);
    }
}

// Dashboard Updates
function updateDashboard() {
    const greeting = document.getElementById('overview-greeting');
    if (greeting) {
        greeting.innerText = userProfile.nickname ? `${userProfile.nickname} 的數據統計` : '數據統計';
    }
    // Calculate today's totals
    let todayEaten = 0, todayPro = 0, todayCarb = 0, todayFat = 0;
    logs.forEach(log => {
        if(log.date === getTodayDateStr() || !log.date) {
            todayEaten += log.cal;
            todayPro += log.pro;
            todayCarb += log.carb;
            todayFat += log.fat;
        }
    });

    const todayTargets = getDayTargets(getTodayDateStr());

    let remaining = todayTargets.cals - todayEaten;
    if (remaining < 0) remaining = 0;

    document.getElementById('cal-eaten').innerText = Math.round(todayEaten);
    document.getElementById('cal-remaining').innerText = Math.round(remaining);
    
    // Arc Math (half-circle circumference = 188.5)
    const arcFill = document.getElementById('cal-arc');
    if (arcFill) {
        let percent = Math.min(todayEaten / todayTargets.cals, 1);
        arcFill.style.strokeDashoffset = 188.5 * percent;
    }

    // Macros Text
    document.getElementById('val-carb').innerText = Math.round(todayCarb * 10) / 10;
    document.getElementById('tar-carb').innerText = todayTargets.carb;
    document.getElementById('val-pro').innerText = Math.round(todayPro * 10) / 10;
    document.getElementById('tar-pro').innerText = todayTargets.pro;
    document.getElementById('val-fat').innerText = Math.round(todayFat * 10) / 10;
    document.getElementById('tar-fat').innerText = todayTargets.fat;

    // Macros g/kg (統一依個人基本資料設定的體重計算，確保基準固定)
    const curWeight = parseFloat(userProfile.weight) || 70;
    const gkgCarbEl = document.getElementById('gkg-carb');
    const gkgProEl = document.getElementById('gkg-pro');
    const gkgFatEl = document.getElementById('gkg-fat');
    if (gkgCarbEl) gkgCarbEl.innerText = `${(todayCarb / curWeight).toFixed(1)} g/kg`;
    if (gkgProEl) gkgProEl.innerText = `${(todayPro / curWeight).toFixed(1)} g/kg`;
    if (gkgFatEl) gkgFatEl.innerText = `${(todayFat / curWeight).toFixed(1)} g/kg`;

    // Macro Bars
    document.getElementById('bar-carb').style.width = Math.min((todayCarb / todayTargets.carb) * 100, 100) + '%';
    document.getElementById('bar-pro').style.width = Math.min((todayPro / todayTargets.pro) * 100, 100) + '%';
    document.getElementById('bar-fat').style.width = Math.min((todayFat / todayTargets.fat) * 100, 100) + '%';

    updateDayTypeUI();
}

// Food DB Logic
let currentAddingMeal = 'snack';
let selectedFood = null;
let editingLogItemId = null;
let currentCart = [];
let activeCategory = 'favorites';

function openFoodDB(meal, targetDateStr) {
    if (!targetDateStr) targetDateStr = getTodayDateStr();
    window.currentAddingDate = targetDateStr;
    currentAddingMeal = meal;
    currentCart = [];
    selectedFoodDbIds.clear();
    updateCartUI();
    
    const d = new Date(targetDateStr);
    const dateStr = d.toLocaleDateString('zh-TW', { month: '2-digit', day: '2-digit' }).replace('/', '月') + '日';
    document.getElementById('db-date-title').innerText = dateStr;
    document.getElementById('db-meal-selector').value = meal;
    changeAddingMeal(meal);
    
    activeCategory = 'favorites';
    renderDBSidebar();
    renderDBContent();

    document.getElementById('food-db-modal').classList.remove('hidden');
}

function changeAddingMeal(meal) {
    currentAddingMeal = meal;
    const mealMap = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };
    document.getElementById('cart-meal-label').innerHTML = `${mealMap[meal]}`;
}

function renderDBSidebar() {
    const sidebar = document.getElementById('db-sidebar');
    sidebar.innerHTML = foodDatabase.categories.map(cat => `
        <div class="sidebar-item ${cat.id === activeCategory ? 'active' : ''}" onclick="switchCategory('${cat.id}')">
            ${cat.name}
        </div>
    `).join('');
}

function switchCategory(catId) {
    activeCategory = catId;
    document.getElementById('food-search-input').value = '';
    renderDBSidebar();
    renderDBContent();
}

document.getElementById('food-search-input').addEventListener('input', (e) => {
    renderDBContent(e.target.value);
});

function renderDBContent(searchQuery = '') {
    const list = document.getElementById('db-food-list');
    let filteredFoods = [];
    
    // 1. Filter out hidden foods
    let visibleFoods = foodDatabase.foods.filter(f => !hiddenFoodIds.includes(f.id));
    
    // 2. Search or Category
    if (searchQuery.trim() !== '') {
        document.getElementById('db-category-title').innerText = '搜尋結果';
        filteredFoods = visibleFoods.filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()));
    } else {
        const catObj = foodDatabase.categories.find(c => c.id === activeCategory);
        const title = catObj ? catObj.name : '';
        if (activeCategory === 'favorites' || activeCategory === 'custom') {
            document.getElementById('db-category-title').innerText = title;
        } else {
            document.getElementById('db-category-title').innerText = title.endsWith('類') ? title : (title + '類');
        }
        
        if (activeCategory === 'favorites') {
            filteredFoods = visibleFoods.filter(f => favoriteFoodIds.includes(f.id));
        } else {
            filteredFoods = visibleFoods.filter(f => f.categoryId === activeCategory);
        }
        
        // 3. Sort by customFoodOrder if exists, then keep pinned foods always on top
        const order = customFoodOrder[activeCategory];
        if (order && order.length > 0) {
            filteredFoods.sort((a, b) => {
                let idxA = order.indexOf(a.id);
                let idxB = order.indexOf(b.id);
                if(idxA === -1) idxA = 999999;
                if(idxB === -1) idxB = 999999;
                return idxA - idxB;
            });
        }
        if (Array.isArray(pinnedFoodIds) && pinnedFoodIds.length > 0) {
            filteredFoods.sort((a, b) => {
                const pinA = pinnedFoodIds.includes(a.id) ? 0 : 1;
                const pinB = pinnedFoodIds.includes(b.id) ? 0 : 1;
                return pinA - pinB;
            });
        }
    }
    
    list.innerHTML = filteredFoods.map(food => {
        const isFav = favoriteFoodIds.includes(food.id) || food.categoryId === 'custom';
        const isPinned = Array.isArray(pinnedFoodIds) && pinnedFoodIds.includes(food.id);
        const cat = foodDatabase.categories.find(c => c.id === food.categoryId) || { icon: 'fluent-emoji-flat:fork-and-knife-with-plate', color: '#ccc' };
        const catColor = cat.color || 'var(--accent-primary)';
        const renderIcon = `<span class="iconify" data-icon="${food.icon}" style="font-size: 24px;"></span>`;
        
        let displayName = food.name;
        let unitName = "";
        const match = food.name.match(/^(.*?)\s*(\(.*?\))$/);
        let estWeight = getEstimatedWeight(food);
        
        if (match) {
            displayName = match[1];
            if (match[2].toLowerCase().includes("g") || match[2].toLowerCase().includes("ml")) {
                unitName = `<div style="font-size: 12px; color: var(--text-muted); font-weight: normal; margin-top: 2px;">${match[2]}</div>`;
            } else {
                unitName = `<div style="font-size: 12px; color: var(--text-muted); font-weight: normal; margin-top: 2px;">${match[2]} <span style="color:#aaa;">(約 ${estWeight}g)</span></div>`;
            }
        } else {
            unitName = `<div style="font-size: 12px; color: var(--text-muted); font-weight: normal; margin-top: 2px;">1份 <span style="color:#aaa;">(約 ${estWeight}g)</span></div>`;
        }

        const pinBadge = isPinned
            ? `<i class="fa-solid fa-thumbtack" style="color: var(--accent-primary); font-size: 11px; margin-left: 5px; vertical-align: middle; transform: rotate(35deg);" title="已置頂"></i>`
            : '';
        const noteBadge = (food.note && food.note.trim())
            ? `<i class="fa-solid fa-note-sticky" style="color: #feca57; font-size: 11px; margin-left: 5px; vertical-align: middle;" title="含備註"></i>`
            : '';

        if (isFoodDBEditMode) {
            const isSelected = selectedFoodDbIds.has(food.id);
            return `
            <div class="food-db-item edit-mode" data-id="${food.id}" style="padding: 12px 4px 12px 6px; flex-direction: column; align-items: stretch; gap: 8px; cursor: pointer; transition: background 0.15s ease; ${isSelected ? 'background: rgba(255, 71, 87, 0.12);' : ''}" onclick="toggleFoodSelection(event, '${food.id}')">
                <div style="display:flex; align-items:flex-start; gap: 8px; width: 100%; min-width: 0;">
                    <div style="color: var(--text-muted); cursor: grab; font-size: 16px; padding: 4px 2px; flex-shrink: 0;" class="drag-handle" onclick="event.stopPropagation()"><i class="fa-solid fa-grip-vertical"></i></div>
                    <div style="display: flex; align-items: center; padding-top: 3px; flex-shrink: 0;" onclick="event.stopPropagation()">
                        <input type="checkbox" class="food-db-checkbox" value="${food.id}" ${isSelected ? 'checked' : ''} style="width: 18px; height: 18px; accent-color: #ff4757; cursor: pointer;" onchange="toggleFoodSelection(event, '${food.id}')">
                    </div>
                    <div style="min-width: 0; flex: 1;">
                        <h4 style="line-height: 1.35; margin: 0; font-size: 14px; word-break: break-word;">${displayName}${pinBadge}${noteBadge}</h4>
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 4px; flex-wrap: wrap;">
                            <div style="font-size: 12px; color: var(--text-muted);"><span style="color: #ff6b6b; font-weight: 600;">${Math.round(food.cals * 10) / 10}</span> ${food.name.includes("100g") ? "kcal / 100g" : "kcal / 份"} ${match ? `<span style="opacity:0.75;">${match[2]}</span>` : ''}</div>
                            <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
                                <button style="background: var(--bg-main); border: 1px solid ${isPinned ? 'var(--accent-primary)' : 'var(--card-border)'}; border-radius: 7px; padding: 4px 8px; font-size: 11px; font-weight: 600; color: ${isPinned ? 'var(--accent-primary)' : 'var(--text-muted)'}; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;" onclick="togglePinFood(event, '${food.id}')" title="${isPinned ? '取消置頂' : '置頂固定'}">
                                    <i class="fa-solid fa-thumbtack" style="transform: rotate(35deg);"></i>${isPinned ? '已置頂' : '置頂'}
                                </button>
                                <button style="background: var(--bg-main); border: 1px solid var(--card-border); border-radius: 7px; padding: 4px 8px; font-size: 11px; font-weight: 600; color: var(--text-muted); cursor: pointer; display: inline-flex; align-items: center; gap: 4px;" onclick="moveFoodToTop(event, '${food.id}')" title="移到最上面">
                                    <i class="fa-solid fa-angles-up"></i>最上
                                </button>
                                <button style="background: var(--bg-main); border: 1px solid var(--card-border); border-radius: 7px; padding: 4px 8px; font-size: 12px; color: #ff4757; cursor: pointer;" onclick="deleteFoodDbItem(event, '${food.id}')" title="刪除此項目">
                                    <i class="fa-solid fa-trash"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            `;
        } else {
            return `
            <div class="food-db-item" onclick="selectFood('${food.id}')" style="gap: 10px;">
                <div style="display:flex; align-items:center; flex: 1; min-width: 0;">
                    <div style="margin-right: 12px; width: 44px; height: 44px; min-width: 44px; flex-shrink: 0; background: ${catColor}20; border-radius: 12px; display: flex; align-items: center; justify-content: center;">${renderIcon}</div>
                    <div style="min-width: 0; flex: 1;">
                        <h4 style="line-height: 1.3; word-break: break-word;">${displayName}${pinBadge}${noteBadge}${unitName}</h4>
                        <p><span style="color: #ff6b6b; font-weight: 600;">${Math.round(food.cals * 10) / 10}</span> ${food.name.includes("100g") ? "kcal / 100g" : "kcal / 份"}</p>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
                    <button style="background:transparent; border:none; padding:4px; font-size:16px;" onclick="toggleFavorite(event, '${food.id}')">
                        ${isFav ? '<i class="fa-solid fa-heart" style="color:#ff6b6b;"></i>' : '<i class="fa-regular fa-heart" style="color:#ccc;"></i>'}
                    </button>
                    <button class="btn-add"><i class="fa-solid fa-plus" style="font-size: 12px;"></i></button>
                </div>
            </div>
            `;
        }
    }).join('');

    // 4. 搜尋時同步從歷史飲食紀錄 (logs) 查找過去吃過的項目（包含已從自訂刪除的食物）
    if (searchQuery.trim() !== '' && !isFoodDBEditMode) {
        const q = searchQuery.trim().toLowerCase();
        const sortedLogs = [...logs].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        const seenKeys = new Set();
        const historyMatches = [];

        sortedLogs.forEach(item => {
            if (!item || !item.name) return;
            const nameMatch = item.name.toLowerCase().includes(q);
            const subMatch = Array.isArray(item.subItems) && item.subItems.some(s => (s.name || '').toLowerCase().includes(q));
            if (!nameMatch && !subMatch) return;

            const key = `${item.name.trim().toLowerCase()}|${Math.round(item.cal || 0)}`;
            if (seenKeys.has(key)) return;
            seenKeys.add(key);
            historyMatches.push(item);
        });

        window._historySearchResults = historyMatches.slice(0, 20);

        if (window._historySearchResults.length > 0) {
            const historyHtml = window._historySearchResults.map((item, idx) => {
                const dateShort = item.date ? item.date.slice(5).replace('-', '/') : '';
                const calVal = Math.round((item.cal || 0) * 10) / 10;
                const cVal = Math.round((item.carb || 0) * 10) / 10;
                const pVal = Math.round((item.pro || 0) * 10) / 10;
                const fVal = Math.round((item.fat || 0) * 10) / 10;
                return `
                    <div style="padding: 12px 0; border-bottom: 1px solid var(--card-border); display: flex; flex-direction: column; gap: 8px;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                            <div style="min-width: 0; flex: 1;">
                                <div style="font-size: 14px; font-weight: 600; color: var(--text-main); line-height: 1.3; word-break: break-word;">
                                    ${item.name}
                                    ${dateShort ? `<span style="font-size: 11px; font-weight: 500; color: var(--text-muted); margin-left: 6px;">${dateShort}</span>` : ''}
                                </div>
                                <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px; display: flex; gap: 8px; flex-wrap: wrap;">
                                    <span><strong style="color: #ff6b6b;">${calVal}</strong> kcal</span>
                                    <span><b style="color: var(--carb-color);">碳</b> ${cVal}g</span>
                                    <span><b style="color: var(--pro-color);">蛋</b> ${pVal}g</span>
                                    <span><b style="color: var(--fat-color);">脂</b> ${fVal}g</span>
                                </div>
                            </div>
                        </div>
                        <div style="display: flex; gap: 8px;">
                            <button type="button" onclick="copyHistoryLogToCart(${idx})" style="flex: 1; border: none; background: rgba(29, 209, 161, 0.14); color: var(--accent-primary); font-size: 12px; font-weight: 600; padding: 7px 10px; border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
                                <i class="fa-solid fa-plus"></i> 加入餐盤
                            </button>
                            <button type="button" onclick="restoreHistoryLogToCustom(${idx})" style="flex: 1; border: 1px solid var(--card-border); background: var(--bg-main); color: var(--text-main); font-size: 12px; font-weight: 600; padding: 7px 10px; border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
                                <i class="fa-solid fa-bookmark" style="color: #feca57;"></i> 存回自訂
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

            list.innerHTML += `
                <div style="margin-top: ${filteredFoods.length > 0 ? '18px' : '4px'}; padding-top: ${filteredFoods.length > 0 ? '14px' : '0'}; ${filteredFoods.length > 0 ? 'border-top: 1px dashed var(--card-border);' : ''}">
                    <div style="font-size: 13px; font-weight: 700; color: var(--accent-primary); margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
                        <i class="fa-solid fa-clock-rotate-left"></i> 過去吃過的紀錄 (${window._historySearchResults.length})
                    </div>
                    ${historyHtml}
                </div>
            `;
        } else if (filteredFoods.length === 0) {
            list.innerHTML = `<div style="text-align: center; padding: 32px 12px; color: var(--text-muted); font-size: 13px;">找不到相關食物或過去飲食紀錄</div>`;
        }
    }

    // Setup Sortable
    if (dbSortable) {
        dbSortable.destroy();
        dbSortable = null;
    }
    if (isFoodDBEditMode) {
        dbSortable = new Sortable(list, {
            animation: 150,
            handle: '.drag-handle',
            onEnd: function (evt) {
                const items = list.querySelectorAll('.food-db-item');
                const newOrder = Array.from(items).map(item => item.getAttribute('data-id'));
                customFoodOrder[activeCategory] = newOrder;
                setAndSync('customFoodOrder', JSON.stringify(customFoodOrder));
            }
        });
        updateBatchDeleteUI();
    }
}

window.toggleFoodDBEditMode = function() {
    isFoodDBEditMode = !isFoodDBEditMode;
    const btn = document.getElementById('btn-edit-food-db');
    const actionButtons = document.getElementById('db-action-buttons');
    const bottomCartBar = document.getElementById('db-bottom-cart-bar');
    const batchBar = document.getElementById('db-batch-delete-bar');
    
    selectedFoodDbIds.clear();

    if (isFoodDBEditMode) {
        btn.innerHTML = '完成';
        btn.style.color = 'var(--accent-primary)';
        btn.style.fontWeight = 'bold';
        if (actionButtons) actionButtons.style.display = 'none';
        if (bottomCartBar) bottomCartBar.style.display = 'none';
        if (batchBar) batchBar.style.display = 'flex';
        updateBatchDeleteUI();
    } else {
        btn.innerHTML = '<i class="fa-solid fa-pen"></i>';
        btn.style.color = 'var(--text-muted)';
        btn.style.fontWeight = 'normal';
        if (actionButtons) actionButtons.style.display = 'flex';
        if (bottomCartBar) bottomCartBar.style.display = 'flex';
        if (batchBar) batchBar.style.display = 'none';
    }
    renderDBContent(document.getElementById('food-search-input').value);
};

window.toggleFoodSelection = function(e, id) {
    if (e && typeof e.stopPropagation === 'function') {
        e.stopPropagation();
    }
    if (selectedFoodDbIds.has(id)) {
        selectedFoodDbIds.delete(id);
    } else {
        selectedFoodDbIds.add(id);
    }
    updateBatchDeleteUI();
    const itemEl = document.querySelector(`.food-db-item.edit-mode[data-id="${id}"]`);
    if (itemEl) {
        const cb = itemEl.querySelector('.food-db-checkbox');
        const isSelected = selectedFoodDbIds.has(id);
        if (cb) cb.checked = isSelected;
        itemEl.style.background = isSelected ? 'rgba(255, 71, 87, 0.12)' : '';
    }
};

window.toggleSelectAllFoodDb = function() {
    const checkboxes = document.querySelectorAll('#db-food-list .food-db-checkbox');
    const visibleIds = Array.from(checkboxes).map(cb => cb.value);
    if (visibleIds.length === 0) return;
    
    const allSelected = visibleIds.every(id => selectedFoodDbIds.has(id));
    if (allSelected) {
        visibleIds.forEach(id => selectedFoodDbIds.delete(id));
    } else {
        visibleIds.forEach(id => selectedFoodDbIds.add(id));
    }
    updateBatchDeleteUI();
    renderDBContent(document.getElementById('food-search-input').value);
};

window.updateBatchDeleteUI = function() {
    const countLabel = document.getElementById('selected-food-count-label');
    const deleteBtn = document.getElementById('btn-batch-delete-food');
    const deleteText = document.getElementById('batch-delete-text');
    const moveBtn = document.getElementById('btn-batch-move-food');
    const selectAllBtn = document.getElementById('btn-select-all-food');
    const count = selectedFoodDbIds.size;
    
    if (countLabel) {
        countLabel.innerText = `已選 ${count} 項`;
    }
    
    if (moveBtn) {
        if (count > 0) {
            moveBtn.style.opacity = '1';
            moveBtn.style.pointerEvents = 'auto';
        } else {
            moveBtn.style.opacity = '0.5';
            moveBtn.style.pointerEvents = 'none';
        }
    }

    if (deleteBtn) {
        if (count > 0) {
            deleteBtn.style.opacity = '1';
            deleteBtn.style.pointerEvents = 'auto';
            if (deleteText) deleteText.innerText = `刪除 (${count})`;
        } else {
            deleteBtn.style.opacity = '0.5';
            deleteBtn.style.pointerEvents = 'none';
            if (deleteText) deleteText.innerText = '刪除';
        }
    }
    
    if (selectAllBtn) {
        const checkboxes = document.querySelectorAll('#db-food-list .food-db-checkbox');
        const visibleIds = Array.from(checkboxes).map(cb => cb.value);
        const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedFoodDbIds.has(id));
        selectAllBtn.innerText = allSelected ? '取消全選' : '全選';
    }
};

window.openBatchMoveCategoryModal = function() {
    if (selectedFoodDbIds.size === 0) return;
    const modal = document.getElementById('batch-move-modal');
    const grid = document.getElementById('batch-move-category-grid');
    const desc = document.getElementById('batch-move-desc');
    if (!modal || !grid) return;

    if (desc) {
        desc.innerText = `將選取的 ${selectedFoodDbIds.size} 個食物永久移動至：`;
    }

    const categories = getAssignableCategories();
    grid.innerHTML = categories.map(cat => `
        <button type="button" style="border: 1px solid var(--card-border); background: var(--bg-main); padding: 12px 10px; border-radius: 14px; font-size: 13px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; text-align: center; color: var(--text-main); transition: background 0.15s; width: 100%; box-sizing: border-box;" onclick="confirmBatchMoveCategory('${cat.id}')">
            ${cat.name}
        </button>
    `).join('');

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
};

window.closeBatchMoveModal = function() {
    const modal = document.getElementById('batch-move-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
};

window.confirmBatchMoveCategory = function(targetCatId) {
    if (selectedFoodDbIds.size === 0) return;
    const targetCat = foodDatabase.categories.find(c => c.id === targetCatId);
    if (!targetCat) return;

    let customChanged = false;
    if (!foodOverrides) foodOverrides = {};

    selectedFoodDbIds.forEach(id => {
        // 1. 更新在 foodDatabase.foods 中的 categoryId 與 icon
        const food = foodDatabase.foods.find(f => f.id === id);
        if (food) {
            food.categoryId = targetCatId;
            if (!food.icon || food.icon === 'fluent-emoji-flat:memo' || food.icon === '❤️') {
                food.icon = targetCat.icon || food.icon;
            }
        }

        // 2. 如果屬於 customFoods，也一併更新
        const cItem = customFoods.find(f => f.id === id);
        if (cItem) {
            cItem.categoryId = targetCatId;
            if (!cItem.icon || cItem.icon === 'fluent-emoji-flat:memo' || cItem.icon === '❤️') {
                cItem.icon = targetCat.icon || cItem.icon;
            }
            customChanged = true;
        }

        // 3. 持久化存入 foodOverrides
        if (!foodOverrides[id]) foodOverrides[id] = {};
        foodOverrides[id].categoryId = targetCatId;
    });

    if (customChanged) {
        setAndSync('customFoods', JSON.stringify(customFoods));
    }
    setAndSync('foodOverrides', JSON.stringify(foodOverrides));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();

    const count = selectedFoodDbIds.size;
    selectedFoodDbIds.clear();
    updateBatchDeleteUI();
    closeBatchMoveModal();

    // 切換至目標分類，讓使用者立刻看到搬移過去的食物
    switchCategory(targetCatId);
    renderDBContent();
    alert(`已將 ${count} 個食物永久移動至「${targetCat.name}」！`);
};

window.deleteSelectedFoodDbItems = function() {
    if (selectedFoodDbIds.size === 0) return;
    const count = selectedFoodDbIds.size;
    if (!confirm(`確定要刪除/隱藏選取的 ${count} 個食物嗎？`)) return;

    let customChanged = false;
    let hiddenChanged = false;

    selectedFoodDbIds.forEach(id => {
        const customIdx = customFoods.findIndex(f => f.id === id);
        if (customIdx >= 0) {
            customFoods.splice(customIdx, 1);
            const dbIdx = foodDatabase.foods.findIndex(f => f.id === id);
            if (dbIdx >= 0) foodDatabase.foods.splice(dbIdx, 1);
            customChanged = true;
        } else {
            if (!hiddenFoodIds.includes(id)) {
                hiddenFoodIds.push(id);
                hiddenChanged = true;
            }
        }
    });

    if (customChanged) {
        setAndSync('customFoods', JSON.stringify(customFoods));
    }
    if (hiddenChanged) {
        setAndSync('hiddenFoodIds', JSON.stringify(hiddenFoodIds));
    }
    if (customChanged || hiddenChanged) {
        if (typeof triggerAutoSync === 'function') triggerAutoSync();
    }

    selectedFoodDbIds.clear();
    updateBatchDeleteUI();
    renderDBContent(document.getElementById('food-search-input').value);
};

window.deleteFoodDbItem = function(e, id) {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if(confirm('確定要刪除/隱藏此食物嗎？')) {
        const customIdx = customFoods.findIndex(f => f.id === id);
        if (customIdx >= 0) {
            customFoods.splice(customIdx, 1);
            setAndSync('customFoods', JSON.stringify(customFoods));
            const dbIdx = foodDatabase.foods.findIndex(f => f.id === id);
            if (dbIdx >= 0) foodDatabase.foods.splice(dbIdx, 1);
        } else {
            if (!hiddenFoodIds.includes(id)) {
                hiddenFoodIds.push(id);
                setAndSync('hiddenFoodIds', JSON.stringify(hiddenFoodIds));
            }
        }
        if (typeof triggerAutoSync === 'function') triggerAutoSync();
        selectedFoodDbIds.delete(id);
        updateBatchDeleteUI();
        renderDBContent(document.getElementById('food-search-input').value);
    }
};

window.togglePinFood = function(e, id) {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (!Array.isArray(pinnedFoodIds)) pinnedFoodIds = [];
    if (pinnedFoodIds.includes(id)) {
        pinnedFoodIds = pinnedFoodIds.filter(fId => fId !== id);
    } else {
        pinnedFoodIds.unshift(id);
    }
    setAndSync('pinnedFoodIds', JSON.stringify(pinnedFoodIds));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
    const searchEl = document.getElementById('food-search-input');
    renderDBContent(searchEl ? searchEl.value : '');
};

window.moveFoodToTop = function(e, id) {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    const list = document.getElementById('db-food-list');
    if (!list) return;
    const currentIds = Array.from(list.querySelectorAll('.food-db-item')).map(el => el.getAttribute('data-id')).filter(Boolean);
    const nextOrder = [id, ...currentIds.filter(fId => fId !== id)];
    customFoodOrder[activeCategory] = nextOrder;
    setAndSync('customFoodOrder', JSON.stringify(customFoodOrder));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
    const searchEl = document.getElementById('food-search-input');
    renderDBContent(searchEl ? searchEl.value : '');
    const dbContent = document.getElementById('db-content');
    if (dbContent) dbContent.scrollTo({ top: 0, behavior: 'smooth' });
};

function closeFoodDB() {
    if (isFoodDBEditMode) {
        toggleFoodDBEditMode();
    }
    selectedFoodDbIds.clear();
    document.getElementById('food-db-modal').classList.add('hidden');
}

window.copyHistoryLogToCart = function(idx) {
    const item = window._historySearchResults && window._historySearchResults[idx];
    if (!item) return;

    const cloned = {
        ...item,
        id: Date.now() + Math.random(),
        pv: 1,
        time: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
        date: window.currentAddingDate || getTodayDateStr(),
        meal: currentAddingMeal
    };
    if (Array.isArray(item.subItems)) {
        cloned.subItems = item.subItems.map(s => ({ ...s }));
    }

    currentCart.push(cloned);
    updateCartUI();
};

window.restoreHistoryLogToCustom = function(idx) {
    const item = window._historySearchResults && window._historySearchResults[idx];
    if (!item) return;

    let baseName = item.name.trim();
    let factor = 1;
    let unitSuffix = '';

    if (item.name.includes('(')) {
        const allMatches = [...item.name.matchAll(/\(([^)]+)\)/g)];
        if (allMatches.length > 0) {
            const desc = allMatches[allMatches.length - 1][1].trim();
            const numMatch = desc.match(/^([\d.]+)\s*(.*)$/);
            if (numMatch) {
                const n = parseFloat(numMatch[1]);
                const u = (numMatch[2] || '').trim();
                if (!isNaN(n) && n > 0) {
                    if (u.toLowerCase() === 'g' || u.toLowerCase() === 'ml') {
                        unitSuffix = ` (${n}${u})`;
                        factor = 1;
                    } else {
                        factor = n;
                        unitSuffix = u && u !== '份' ? ` (1${u})` : '';
                    }
                }
            }
        }
        baseName = item.name.split(' (')[0].trim();
    }

    const finalName = `${baseName}${unitSuffix}`.trim();
    const unitCals = Math.round(((item.cal || 0) / factor) * 10) / 10;
    const unitPro  = Math.round(((item.pro  || 0) / factor) * 10) / 10;
    const unitCarb = Math.round(((item.carb || 0) / factor) * 10) / 10;
    const unitFat  = Math.round(((item.fat  || 0) / factor) * 10) / 10;

    const duplicate = customFoods.find(f => f.name === finalName && Math.abs((f.cals || 0) - unitCals) < 1);
    if (duplicate) {
        alert(`自訂食物中已經有「${finalName}」了！`);
        return;
    }

    const newFood = {
        id: 'cf_' + Date.now(),
        categoryId: 'custom',
        name: finalName,
        cals: unitCals,
        macros: { p: unitPro, c: unitCarb, f: unitFat },
        icon: 'fluent-emoji-flat:memo'
    };

    customFoods.push(newFood);
    foodDatabase.foods.unshift(newFood);
    setAndSync('customFoods', JSON.stringify(customFoods));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();

    const searchEl = document.getElementById('food-search-input');
    renderDBContent(searchEl ? searchEl.value : '');
    alert(`已將「${finalName}」(${unitCals} kcal) 存回自訂食物！`);
};

function selectFood(foodId) {
    editingLogItemId = null;
    selectedFood = foodDatabase.foods.find(f => f.id === foodId);
    if (!selectedFood) return;
    
    // 關閉編輯模式並確保顯示一般模式
    closeFoodNutritionEdit(false);
    const btnToggleEdit = document.getElementById('btn-toggle-edit-nutrition');
    if (btnToggleEdit) btnToggleEdit.style.display = '';
    const btnAddFood = document.getElementById('btn-add-food');
    if (btnAddFood) btnAddFood.innerText = '確認加入';

    document.getElementById('setup-food-name').innerText = selectedFood.name;
    
    let weightPerServing = getEstimatedWeight(selectedFood);
    let isGrams = selectedFood.name.includes('100g');
    let defaultUnit = isGrams ? 'g' : 'serving';
    let defaultAmount = isGrams ? 100 : 1;
    
    selectedFood.baseUnit = defaultUnit;
    selectedFood.baseAmount = defaultAmount;
    selectedFood.weightPerServing = weightPerServing;
    
    const unitSelectEl = document.getElementById('setup-unit-label');
    if (unitSelectEl) {
        unitSelectEl.value = defaultUnit;
        const gOption = unitSelectEl.querySelector('option[value="g"]');
        if (gOption) {
            gOption.disabled = false;
        }
    }
    
    document.getElementById('setup-grams').value = defaultAmount;
    syncFoodNoteUI();
    updateFoodSetup();
    document.getElementById('food-setup-modal').classList.add('open');
}

let foodNoteSaveTimer = null;

function updateFoodNoteBtnStyle(hasNote, isOpen) {
    const btn = document.getElementById('btn-toggle-food-note');
    const icon = document.getElementById('food-note-btn-icon');
    if (!btn || !icon) return;
    if (hasNote || isOpen) {
        btn.style.color = '#feca57';
        btn.style.background = 'rgba(254, 202, 87, 0.14)';
        btn.style.borderColor = 'rgba(254, 202, 87, 0.4)';
        icon.className = 'fa-solid fa-note-sticky';
    } else {
        btn.style.color = 'var(--text-muted)';
        btn.style.background = 'var(--bg-main)';
        btn.style.borderColor = 'var(--card-border)';
        icon.className = 'fa-regular fa-note-sticky';
    }
}

function syncFoodNoteUI() {
    const panel = document.getElementById('food-note-panel');
    const input = document.getElementById('setup-food-note-input');
    const btn = document.getElementById('btn-toggle-food-note');
    if (panel) panel.style.display = 'none';
    if (!selectedFood) return;
    const isTemp = String(selectedFood.id || '').startsWith('temp_');
    if (btn) btn.style.display = isTemp ? 'none' : 'inline-flex';
    const noteStr = selectedFood.note || '';
    if (input) {
        input.value = noteStr;
        input.style.height = 'auto';
    }
    updateFoodNoteBtnStyle(Boolean(noteStr.trim()), false);
}

window.toggleFoodNotePanel = function(e) {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (!selectedFood) return;
    const panel = document.getElementById('food-note-panel');
    const input = document.getElementById('setup-food-note-input');
    if (!panel) return;
    const isOpening = panel.style.display === 'none';
    panel.style.display = isOpening ? 'block' : 'none';
    const hasNote = Boolean((selectedFood.note || '').trim());
    updateFoodNoteBtnStyle(hasNote, isOpening);
    if (isOpening && input) {
        input.style.height = 'auto';
        input.style.height = Math.max(54, input.scrollHeight) + 'px';
        if (!hasNote) setTimeout(() => input.focus(), 50);
    }
};

function saveSelectedFoodNote(noteVal) {
    if (!selectedFood || String(selectedFood.id || '').startsWith('temp_')) return;
    selectedFood.note = noteVal;
    const dbItem = foodDatabase.foods.find(f => f.id === selectedFood.id);
    if (dbItem) dbItem.note = noteVal;

    if (String(selectedFood.id).startsWith('cf_') || customFoods.some(f => f.id === selectedFood.id)) {
        const cItem = customFoods.find(f => f.id === selectedFood.id);
        if (cItem) {
            cItem.note = noteVal;
            setAndSync('customFoods', JSON.stringify(customFoods));
        }
    }

    if (!foodOverrides) foodOverrides = {};
    foodOverrides[selectedFood.id] = {
        ...(foodOverrides[selectedFood.id] || {}),
        note: noteVal
    };
    setAndSync('foodOverrides', JSON.stringify(foodOverrides));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();

    const searchInput = document.getElementById('food-search-input');
    if (searchInput && !document.getElementById('food-db-modal').classList.contains('hidden')) {
        renderDBContent(searchInput.value);
    }
}

(function initFoodNoteInput() {
    const noteInput = document.getElementById('setup-food-note-input');
    if (noteInput) {
        noteInput.addEventListener('input', () => {
            if (!selectedFood) return;
            noteInput.style.height = 'auto';
            noteInput.style.height = Math.max(54, noteInput.scrollHeight) + 'px';
            const val = noteInput.value;
            selectedFood.note = val;
            updateFoodNoteBtnStyle(Boolean(val.trim()), true);

            const statusEl = document.getElementById('food-note-save-status');
            if (statusEl) {
                statusEl.innerText = '儲存中...';
                statusEl.style.opacity = '0.8';
            }
            if (foodNoteSaveTimer) clearTimeout(foodNoteSaveTimer);
            foodNoteSaveTimer = setTimeout(() => {
                saveSelectedFoodNote(val);
                if (statusEl) {
                    statusEl.innerText = '✓ 已儲存';
                    statusEl.style.opacity = '1';
                    setTimeout(() => { statusEl.style.opacity = '0'; }, 1500);
                }
            }, 350);
        });
    }
})();

window.toggleFoodNutritionEdit = function(e) {
    if (e && typeof e.stopPropagation === 'function') {
        e.stopPropagation();
    }
    if (!selectedFood) return;
    const editView = document.getElementById('food-setup-view-edit');
    const normalView = document.getElementById('food-setup-view-normal');
    const btnToggle = document.getElementById('btn-toggle-edit-nutrition');
    
    const isEditing = editView && editView.style.display !== 'none';
    if (isEditing) {
        closeFoodNutritionEdit(true, e);
    } else {
        if (normalView) normalView.style.display = 'none';
        if (editView) editView.style.display = 'block';
        if (btnToggle) {
            btnToggle.style.display = 'none';
        }

        // 填入當前基準數值
        const editName = document.getElementById('setup-edit-name');
        if (editName) editName.value = selectedFood.name || '';
        const editCals = document.getElementById('setup-edit-cals');
        const editCarb = document.getElementById('setup-edit-carb');
        const editPro = document.getElementById('setup-edit-pro');
        const editFat = document.getElementById('setup-edit-fat');
        const editWeight = document.getElementById('setup-edit-weight');

        if (editCals) editCals.value = selectedFood.cals ?? '';
        if (editCarb) editCarb.value = selectedFood.macros ? (selectedFood.macros.c ?? '') : '';
        if (editPro) editPro.value = selectedFood.macros ? (selectedFood.macros.p ?? '') : '';
        if (editFat) editFat.value = selectedFood.macros ? (selectedFood.macros.f ?? '') : '';

        // 填入當前所屬分類
        const editCatSelect = document.getElementById('setup-edit-category');
        if (editCatSelect) {
            editCatSelect.innerHTML = getAssignableCategories().map(c => 
                `<option value="${c.id}" ${c.id === (selectedFood.categoryId || 'custom') ? 'selected' : ''}>${c.name}</option>`
            ).join('');
        }

        const is100g = selectedFood.name.includes('100g');
        const weightContainer = document.getElementById('setup-edit-weight-container');
        
        if (is100g) {
            if (weightContainer) weightContainer.style.display = 'none';
        } else {
            const currentWeight = selectedFood.weightPerServing || getEstimatedWeight(selectedFood);
            if (weightContainer) {
                weightContainer.style.display = 'block';
                if (editWeight) editWeight.value = currentWeight || 100;
            }
        }
    }
};

window.closeFoodNutritionEdit = function(updateViews = true, e = null) {
    if (e && typeof e.stopPropagation === 'function') {
        e.stopPropagation();
    }
    const editView = document.getElementById('food-setup-view-edit');
    const normalView = document.getElementById('food-setup-view-normal');
    const btnToggle = document.getElementById('btn-toggle-edit-nutrition');
    if (editView) editView.style.display = 'none';
    if (normalView) normalView.style.display = 'block';
    if (btnToggle) {
        btnToggle.style.display = 'inline-flex';
        btnToggle.innerHTML = '<i class="fa-solid fa-pen-to-square"></i>';
    }
    if (updateViews && selectedFood) {
        updateFoodSetup();
    }
};

window.saveFoodNutritionEdit = function() {
    if (!selectedFood) return;
    
    const calsInput = parseFloat(document.getElementById('setup-edit-cals').value);
    const carbInput = parseFloat(document.getElementById('setup-edit-carb').value);
    const proInput = parseFloat(document.getElementById('setup-edit-pro').value);
    const fatInput = parseFloat(document.getElementById('setup-edit-fat').value);
    
    if (isNaN(calsInput) || calsInput < 0) {
        alert('請輸入正確的熱量數值 (kcal)');
        return;
    }

    const nameEl = document.getElementById('setup-edit-name');
    const newName = nameEl ? nameEl.value.trim().replace(/\s+/g, ' ') : selectedFood.name;
    if (!newName) {
        alert('品項名稱不能為空');
        return;
    }
    const nameChanged = newName !== selectedFood.name;
    if (nameChanged && foodDatabase.foods.some(f => f.id !== selectedFood.id && f.name === newName)) {
        if (!confirm(`食物庫已有同名品項「${newName}」，確定仍要使用此名稱？`)) return;
    }
    const safeCarb = isNaN(carbInput) || carbInput < 0 ? 0 : Math.round(carbInput * 10) / 10;
    const safePro = isNaN(proInput) || proInput < 0 ? 0 : Math.round(proInput * 10) / 10;
    const safeFat = isNaN(fatInput) || fatInput < 0 ? 0 : Math.round(fatInput * 10) / 10;
    const safeCals = Math.round(calsInput * 10) / 10;
    
    let weightPerServing = selectedFood.weightPerServing;
    const weightContainer = document.getElementById('setup-edit-weight-container');
    if (weightContainer && weightContainer.style.display !== 'none') {
        const wInput = parseFloat(document.getElementById('setup-edit-weight').value);
        if (!isNaN(wInput) && wInput > 0) {
            weightPerServing = Math.round(wInput);
        }
    }

    const editCatSelect = document.getElementById('setup-edit-category');
    const newCategory = editCatSelect ? editCatSelect.value : selectedFood.categoryId;
    const catChanged = newCategory && newCategory !== selectedFood.categoryId;
    const targetCat = catChanged ? foodDatabase.categories.find(c => c.id === newCategory) : null;
    
    // 更新 selectedFood 直接取代原數值與分類
    selectedFood.name = newName;
    selectedFood.cals = safeCals;
    selectedFood.macros = { p: safePro, c: safeCarb, f: safeFat };
    if (newCategory) selectedFood.categoryId = newCategory;
    if (weightPerServing) selectedFood.weightPerServing = weightPerServing;
    if (targetCat && (!selectedFood.icon || selectedFood.icon === 'fluent-emoji-flat:memo' || selectedFood.icon === '❤️')) {
        selectedFood.icon = targetCat.icon || selectedFood.icon;
    }
    
    // 更新食物資料庫主列表中的物件
    const dbItem = foodDatabase.foods.find(f => f.id === selectedFood.id);
    if (dbItem) {
        dbItem.name = newName;
        dbItem.cals = safeCals;
        dbItem.macros = { p: safePro, c: safeCarb, f: safeFat };
        if (newCategory) dbItem.categoryId = newCategory;
        if (weightPerServing) dbItem.weightPerServing = weightPerServing;
        if (targetCat && (!dbItem.icon || dbItem.icon === 'fluent-emoji-flat:memo' || dbItem.icon === '❤️')) {
            dbItem.icon = targetCat.icon || dbItem.icon;
        }
    }
    
    // 如果屬於 customFoods，也一併更新
    if (selectedFood.id.startsWith('cf_') || customFoods.some(f => f.id === selectedFood.id)) {
        const cItem = customFoods.find(f => f.id === selectedFood.id);
        if (cItem) {
            cItem.name = newName;
            cItem.cals = safeCals;
            cItem.macros = { p: safePro, c: safeCarb, f: safeFat };
            if (newCategory) cItem.categoryId = newCategory;
            if (weightPerServing) cItem.weightPerServing = weightPerServing;
            if (targetCat && (!cItem.icon || cItem.icon === 'fluent-emoji-flat:memo' || cItem.icon === '❤️')) {
                cItem.icon = targetCat.icon || cItem.icon;
            }
            setAndSync('customFoods', JSON.stringify(customFoods));
        }
    }
    
    // 記錄到 foodOverrides 以持久化取代
    if (!foodOverrides) foodOverrides = {};
    foodOverrides[selectedFood.id] = {
        ...(foodOverrides[selectedFood.id] || {}),
        ...(nameChanged || (foodOverrides[selectedFood.id] && foodOverrides[selectedFood.id].name) ? { name: newName } : {}),
        cals: safeCals,
        macros: { p: safePro, c: safeCarb, f: safeFat },
        ...(weightPerServing ? { weightPerServing } : {}),
        ...(newCategory ? { categoryId: newCategory } : {}),
        ...(typeof selectedFood.note === 'string' ? { note: selectedFood.note } : {})
    };
    setAndSync('foodOverrides', JSON.stringify(foodOverrides));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();

    const setupNameEl = document.getElementById('setup-food-name');
    if (setupNameEl) setupNameEl.innerText = newName;
    
    // 更新食物清單 UI（直接呈現替換後的新數值）
    renderDBContent(document.getElementById('food-search-input').value);
    
    closeFoodNutritionEdit();

    if (catChanged && targetCat) {
        switchCategory(newCategory);
        renderDBContent();
        alert(`已成功將此食物永久移動至「${targetCat.name}」！`);
    }
};

window.handleUnitChange = function() {
    if (!selectedFood) return;
    const unit = document.getElementById('setup-unit-label').value;
    if (unit === 'g') {
        document.getElementById('setup-grams').value = selectedFood.weightPerServing || 100;
    } else {
        document.getElementById('setup-grams').value = 1;
    }
    updateFoodSetup();
};

window.adjustFoodAmount = function(delta) {
    const input = document.getElementById('setup-grams');
    if (!input) return;
    const unitSelect = document.getElementById('setup-unit-label');
    const unit = unitSelect ? unitSelect.value : 'serving';
    let currentVal = parseFloat(input.value);
    if (isNaN(currentVal)) currentVal = unit === 'serving' ? 1 : 100;
    
    let newVal = currentVal;
    if (unit === 'serving') {
        if (delta > 0) {
            if (currentVal < 1) {
                newVal = 1;
            } else {
                newVal = Math.round((currentVal + 1) * 10) / 10;
            }
        } else {
            if (currentVal > 1) {
                newVal = Math.round((currentVal - 1) * 10) / 10;
            } else if (currentVal > 0.5) {
                newVal = 0.5;
            } else {
                newVal = 0.5;
            }
        }
    } else {
        // unit === 'g'
        const step = 10;
        newVal = Math.max(step, Math.round((currentVal + (delta * step)) * 10) / 10);
    }
    
    input.value = newVal;
    updateFoodSetup();
};

function toggleFavorite(e, id) {
    e.stopPropagation();
    
    
    if (favoriteFoodIds.includes(id)) {
        favoriteFoodIds = favoriteFoodIds.filter(fId => fId !== id);
    } else {
        favoriteFoodIds.push(id);
    }
    setAndSync('favoriteFoodIds', JSON.stringify(favoriteFoodIds));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
    renderDBContent(document.getElementById('food-search-input').value);
}

function closeFoodSetup() {
    document.getElementById('food-setup-modal').classList.remove('open');
    closeFoodNutritionEdit(false);
    selectedFood = null;
    editingLogItemId = null;
    const btnAddFood = document.getElementById('btn-add-food');
    if (btnAddFood) btnAddFood.innerText = '確認加入';
    const btnToggleEdit = document.getElementById('btn-toggle-edit-nutrition');
    if (btnToggleEdit) btnToggleEdit.style.display = '';
}

window.openEditLogItem = function(logId) {
    const logItem = logs.find(l => String(l.id) === String(logId));
    if (!logItem) return;

    editingLogItemId = logItem.id;
    closeFoodNutritionEdit(false);

    let desc = '1份';
    let baseName = logItem.name;
    if (logItem.name && logItem.name.includes('(')) {
        const allMatches = [...logItem.name.matchAll(/\(([^)]+)\)/g)];
        if (allMatches.length > 0) {
            desc = allMatches[allMatches.length - 1][1].trim();
        }
        baseName = logItem.name.split(' (')[0].trim();
    }

    const numMatch = desc.match(/^([\d.]+)\s*(.*)$/);
    const curVal = numMatch ? (parseFloat(numMatch[1]) || 1) : 1;
    const curUnitRaw = numMatch ? (numMatch[2] || '').trim() : '份';
    const isGramLog = curUnitRaw.toLowerCase() === 'g';

    let dbFood = (logItem.foodId && foodDatabase.foods.find(f => f.id === logItem.foodId)) ||
                 foodDatabase.foods.find(f => f.name.split(/\s*\(/)[0].trim() === baseName || f.name.trim() === baseName);

    const btnToggleEdit = document.getElementById('btn-toggle-edit-nutrition');
    if (dbFood) {
        selectedFood = dbFood;
        selectedFood.weightPerServing = getEstimatedWeight(selectedFood);
        if (btnToggleEdit) btnToggleEdit.style.display = '';
    } else {
        // 找不到對應資料庫項目時（如 AI 掃描或已刪除的自訂食物），以該筆紀錄反推單份基準
        const baseFactor = isGramLog ? (curVal / 100 || 1) : (curVal || 1);
        const unitSuffix = isGramLog ? '100g' : `1${curUnitRaw || '份'}`;
        selectedFood = {
            id: logItem.foodId || ('temp_' + logItem.id),
            name: `${baseName} (${unitSuffix})`,
            cals: Math.round(((logItem.cal || 0) / baseFactor) * 10) / 10,
            macros: {
                p: Math.round(((logItem.pro || 0) / baseFactor) * 10) / 10,
                c: Math.round(((logItem.carb || 0) / baseFactor) * 10) / 10,
                f: Math.round(((logItem.fat || 0) / baseFactor) * 10) / 10
            },
            weightPerServing: 100
        };
        if (btnToggleEdit) btnToggleEdit.style.display = 'none';
    }

    document.getElementById('setup-food-name').innerText = selectedFood.name;

    const unitSelectEl = document.getElementById('setup-unit-label');
    const currentUnit = isGramLog ? 'g' : 'serving';
    if (unitSelectEl) {
        unitSelectEl.value = currentUnit;
        const gOption = unitSelectEl.querySelector('option[value="g"]');
        if (gOption) gOption.disabled = false;
    }

    let initAmount = curVal;
    if (!isGramLog && selectedFood.name.toLowerCase().includes('100g') && curUnitRaw.toLowerCase() === 'g') {
        initAmount = curVal;
    }
    document.getElementById('setup-grams').value = initAmount;

    const btnAddFood = document.getElementById('btn-add-food');
    if (btnAddFood) btnAddFood.innerText = '儲存修改';

    syncFoodNoteUI();
    updateFoodSetup();
    document.getElementById('food-setup-modal').classList.add('open');
};

// 阻止 food-setup-modal 內部的點擊冒泡到 document
const setupModalEl = document.getElementById('food-setup-modal');
if (setupModalEl) {
    setupModalEl.addEventListener('click', (e) => {
        e.stopPropagation();
    });
}

// Close setup modal when clicking outside of it
document.addEventListener('click', (e) => {
    const setupModal = document.getElementById('food-setup-modal');
    if (setupModal && setupModal.classList.contains('open')) {
        // 若點擊的節點已從 DOM 樹被移除（如點擊後替換的圖示），或點擊在 setupModal 內部，不關閉
        if (!document.contains(e.target) || setupModal.contains(e.target)) return;
        // 若點擊的是打開 setupModal 的食物項目，也不關閉
        if (e.target.closest('.food-db-item') || e.target.closest('.meal-item')) return;
        
        closeFoodSetup();
    }
});

document.getElementById('setup-grams').addEventListener('input', updateFoodSetup);

function updateFoodSetup() {
    if(!selectedFood) return;
    const inputVal = parseFloat(document.getElementById('setup-grams').value) || 0;
    const unit = document.getElementById('setup-unit-label').value;
    
    let multi = 0;
    if (unit === 'serving') {
        multi = inputVal;
    } else {
        if (selectedFood.name.includes('100g')) {
            multi = inputVal / 100;
        } else {
            multi = inputVal / selectedFood.weightPerServing;
        }
    }
    
    document.getElementById('setup-cal').innerText = Math.round(selectedFood.cals * multi * 10) / 10;
    document.getElementById('setup-pro').innerText = Math.round(selectedFood.macros.p * multi * 10) / 10;
    document.getElementById('setup-carb').innerText = Math.round(selectedFood.macros.c * multi * 10) / 10;
    document.getElementById('setup-fat').innerText = Math.round(selectedFood.macros.f * multi * 10) / 10;
}

document.getElementById('btn-add-food').addEventListener('click', () => {
    if(!selectedFood) return;
    const inputVal = parseFloat(document.getElementById('setup-grams').value) || 0;
    const unit = document.getElementById('setup-unit-label').value;
    const displayUnit = unit === 'g' ? 'g' : '份';
    
    let multi = 0;
    if (unit === 'serving') {
        multi = inputVal / 1;
    } else {
        if (selectedFood.name.includes('100g')) {
            multi = inputVal / 100;
        } else {
            multi = inputVal / selectedFood.weightPerServing;
        }
    }

    let baseName = selectedFood.name;
    let specMatch = selectedFood.name.match(/^(.*?)\s*\((.*?)\)$/);
    let finalDesc = '';

    if (specMatch) {
        baseName = specMatch[1];
        const rawSpec = specMatch[2]; // 例如 "1顆" 或 "1平碗/160g" 或 "100g"
        
        if (unit === 'g') {
            finalDesc = `${inputVal}g`;
        } else {
            // 嘗試提取單位量詞，例如 "1顆" -> "顆"
            const countMatch = rawSpec.match(/^1([^\d\/gml\s]+)(\/.*)?$/);
            if (countMatch) {
                const unitWord = countMatch[1];
                finalDesc = `${inputVal}${unitWord}`;
            } else if (rawSpec.toLowerCase().includes('100g')) {
                finalDesc = `${Math.round(inputVal * 100 * 10) / 10}g`;
            } else {
                finalDesc = `${inputVal}份`;
            }
        }
    } else {
        finalDesc = `${inputVal}${displayUnit}`;
    }

    if (editingLogItemId !== null) {
        const logIdx = logs.findIndex(l => String(l.id) === String(editingLogItemId));
        if (logIdx >= 0) {
            logs[logIdx] = {
                ...logs[logIdx],
                foodId: selectedFood.id,
                pv: 1,
                name: `${baseName} (${finalDesc})`,
                cal: Math.round(selectedFood.cals * multi * 10) / 10,
                pro: Math.round(selectedFood.macros.p * multi * 10) / 10,
                carb: Math.round(selectedFood.macros.c * multi * 10) / 10,
                fat: Math.round(selectedFood.macros.f * multi * 10) / 10,
            };
            setAndSync('fitness_logs', JSON.stringify(logs));
            if (typeof triggerAutoSync === 'function') triggerAutoSync();
            renderLogs();
            updateDashboard();
        }
        closeFoodSetup();
        return;
    }

    const newLog = {
        id: Date.now() + Math.random(),
        foodId: selectedFood.id,
        pv: 1,
        img: '', 
        time: new Date().toLocaleTimeString('zh-TW', {hour: '2-digit', minute:'2-digit'}),
        date: window.currentAddingDate || getTodayDateStr(),
        meal: currentAddingMeal,
        name: `${baseName} (${finalDesc})`,
        cal: Math.round(selectedFood.cals * multi * 10) / 10,
        pro: Math.round(selectedFood.macros.p * multi * 10) / 10,
        carb: Math.round(selectedFood.macros.c * multi * 10) / 10,
        fat: Math.round(selectedFood.macros.f * multi * 10) / 10,
    };

    currentCart.push(newLog);
    updateCartUI();
    closeFoodSetup();
});

function updateCartUI() {
    const badge = document.getElementById('cart-badge');
    if(currentCart.length > 0) {
        badge.innerText = currentCart.length;
        badge.style.display = 'flex';
    } else {
        badge.style.display = 'none';
        closeCartModal();
    }
}

function openCartModal() {
    if(currentCart.length === 0) return;
    
    const container = document.getElementById('cart-items-container');
    let html = '';
    currentCart.forEach((item, index) => {
        html += `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--card-border);">
                <div>
                    <div style="font-size: 15px; font-weight: 500;">${item.name}</div>
                    <div style="font-size: 12px; color: var(--text-muted);">${Math.round(item.cal * 10) / 10} kcal • 碳${Math.round((item.carb || 0) * 10) / 10}g 蛋${Math.round((item.pro || 0) * 10) / 10}g 脂${Math.round((item.fat || 0) * 10) / 10}g</div>
                </div>
                <button class="btn-icon" style="color: #ff4757; border:none; width:32px; height:32px;" onclick="removeCartItem(${index})"><i class="fa-solid fa-minus-circle" style="font-size:20px;"></i></button>
            </div>
        `;
    });
    container.innerHTML = html;
    document.getElementById('cart-modal').classList.remove('hidden');
}

function closeCartModal() {
    document.getElementById('cart-modal').classList.add('hidden');
}

function removeCartItem(index) {
    currentCart.splice(index, 1);
    updateCartUI();
    if(currentCart.length > 0) {
        openCartModal();
    }
}

function commitCart() {
    if(currentCart.length > 0) {
        logs.unshift(...currentCart.reverse());
        setAndSync('fitness_logs', JSON.stringify(logs));
        if (typeof triggerAutoSync === 'function') triggerAutoSync();
        renderLogs();
        updateDashboard();
    }
    closeFoodDB();
    document.querySelector('[data-target="view-log"]').click();
}

function copyYesterdayMeal() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yestStr = d.toLocaleDateString('en-CA');
    
    const yestLogs = logs.filter(log => (log.date || getTodayDateStr()) === yestStr && log.meal === currentAddingMeal);
    
    if(yestLogs.length > 0) {
        yestLogs.forEach(log => {
            currentCart.push({
                ...log,
                id: Date.now() + Math.random(),
                date: window.currentAddingDate || getTodayDateStr()
            });
        });
        updateCartUI();
        
        const mealMap = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };
        alert(`已將昨日的 ${mealMap[currentAddingMeal]} 共 ${yestLogs.length} 項食物加入待選餐盤中！請點擊左下角「待選餐盤」確認送出。`);
    } else {
        alert('昨日此餐無任何紀錄。');
    }
}


// Daily Tracking
function setupDailyTracking() {
    const waterVal = document.getElementById('water-val');
    const inputDailyWeight = document.getElementById('daily-weight');

    waterVal.innerText = dailyData[getTodayDateStr()].water;
    inputDailyWeight.value = dailyData[getTodayDateStr()].weight;

    document.getElementById('btn-water-plus').addEventListener('click', () => {
        dailyData[getTodayDateStr()].water += 250; 
        updateDailyData();
    });

    document.getElementById('btn-water-minus').addEventListener('click', () => {
        dailyData[getTodayDateStr()].water = Math.max(0, dailyData[getTodayDateStr()].water - 250);
        updateDailyData();
    });

    inputDailyWeight.addEventListener('change', (e) => {
        const newWeight = parseFloat(e.target.value);
        if (!isNaN(newWeight)) {
            dailyData[getTodayDateStr()].weight = newWeight;
            updateDailyData();
        }
    });

    setupDashboardMemo();
}

let currentMemoMode = 'pinned';
let memoSaveTimer = null;

function autoResizeMemo(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.max(76, el.scrollHeight) + 'px';
}

function renderDashboardMemo() {
    const memoInput = document.getElementById('dashboard-memo-input');
    if (!memoInput || document.activeElement === memoInput) return;
    const todayStr = getTodayDateStr();
    if (!dailyData[todayStr]) dailyData[todayStr] = { water: 0, weight: userProfile.weight || 70 };
    if (currentMemoMode === 'pinned') {
        memoInput.value = dailyData._pinnedMemo || '';
        memoInput.placeholder = '記錄跨日保存的飲食備忘、採買清單、訓練目標...（自動雲端同步）';
    } else {
        memoInput.value = dailyData[todayStr].note || '';
        memoInput.placeholder = `記錄今天 (${todayStr.slice(5)}) 的身體狀態、睡眠或訓練心得...`;
    }
    autoResizeMemo(memoInput);
}

window.switchMemoMode = function(mode) {
    currentMemoMode = mode === 'daily' ? 'daily' : 'pinned';
    const btnPinned = document.getElementById('btn-memo-pinned');
    const btnDaily = document.getElementById('btn-memo-daily');
    if (btnPinned && btnDaily) {
        if (currentMemoMode === 'pinned') {
            btnPinned.style.background = 'var(--accent-primary)';
            btnPinned.style.color = '#fff';
            btnDaily.style.background = 'transparent';
            btnDaily.style.color = 'var(--text-muted)';
        } else {
            btnDaily.style.background = 'var(--accent-primary)';
            btnDaily.style.color = '#fff';
            btnPinned.style.background = 'transparent';
            btnPinned.style.color = 'var(--text-muted)';
        }
    }
    const memoInput = document.getElementById('dashboard-memo-input');
    if (memoInput) memoInput.blur();
    renderDashboardMemo();
};

function setupDashboardMemo() {
    const memoInput = document.getElementById('dashboard-memo-input');
    if (!memoInput) return;
    renderDashboardMemo();
    memoInput.addEventListener('input', () => {
        autoResizeMemo(memoInput);
        const todayStr = getTodayDateStr();
        if (!dailyData[todayStr]) dailyData[todayStr] = { water: 0, weight: userProfile.weight || 70 };
        if (currentMemoMode === 'pinned') {
            dailyData._pinnedMemo = memoInput.value;
        } else {
            dailyData[todayStr].note = memoInput.value;
        }
        const statusEl = document.getElementById('memo-save-status');
        if (statusEl) {
            statusEl.innerText = '儲存中...';
            statusEl.style.opacity = '0.8';
        }
        if (memoSaveTimer) clearTimeout(memoSaveTimer);
        memoSaveTimer = setTimeout(() => {
            setAndSync('fitness_daily', JSON.stringify(dailyData));
            if (typeof triggerAutoSync === 'function') triggerAutoSync();
            if (statusEl) {
                statusEl.innerText = '✓ 已儲存';
                statusEl.style.opacity = '1';
                setTimeout(() => { statusEl.style.opacity = '0'; }, 1800);
            }
        }, 400);
    });
}

function updateDailyData() {
    renderDashboardMemo();
    document.getElementById('water-val').innerText = dailyData[getTodayDateStr()].water;
    
    const inputDailyWeight = document.getElementById('daily-weight');
    if (inputDailyWeight && document.activeElement !== inputDailyWeight) {
        inputDailyWeight.value = dailyData[getTodayDateStr()].weight || userProfile.weight || 70;
    }
    
    // Also update burned
    const burnedEl = document.getElementById('cal-burned');
    if (burnedEl) {
        burnedEl.innerText = dailyData[getTodayDateStr()].burned || 0;
    }
    const burnedTimeEl = document.getElementById('cal-burned-time');
    const burnedTimeValEl = document.getElementById('cal-burned-time-val');
    if (burnedTimeEl && burnedTimeValEl) {
        const bTime = dailyData[getTodayDateStr()].burnedTime || 0;
        if (bTime > 0) {
            burnedTimeValEl.innerText = bTime;
            burnedTimeEl.style.display = 'inline-flex';
        } else {
            burnedTimeEl.style.display = 'none';
        }
    }

    setAndSync('fitness_daily', JSON.stringify(dailyData));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
}

window.promptEditWater = function() {
    if (!dailyData[getTodayDateStr()]) {
        dailyData[getTodayDateStr()] = { water: 0, weight: userProfile.weight || 70 };
    }
    const current = dailyData[getTodayDateStr()].water || 0;
    document.getElementById('water-input-val').value = current;
    document.getElementById('water-setup-modal').style.display = 'flex';
};

window.closeWaterModal = function() {
    document.getElementById('water-setup-modal').style.display = 'none';
};

window.confirmWaterEdit = function() {
    const val = document.getElementById('water-input-val').value;
    if (val !== null && val.trim() !== '' && !isNaN(val)) {
        dailyData[getTodayDateStr()].water = Math.max(0, parseInt(val) || 0);
        updateDailyData();
        renderLogs();
    }
    closeWaterModal();
};

let activeBurnedDate = getTodayDateStr();

window.promptEditBurned = function(targetDate) {
    activeBurnedDate = targetDate || (typeof selectedLogDate !== 'undefined' && selectedLogDate) || getTodayDateStr();
    if (!dailyData[activeBurnedDate]) {
        dailyData[activeBurnedDate] = { water: 0, weight: userProfile.weight || 70, burned: 0, burnedTime: 0 };
    }
    const current = dailyData[activeBurnedDate].burned || 0;
    const currentTime = dailyData[activeBurnedDate].burnedTime || 0;
    
    const dateInput = document.getElementById('burned-date-input');
    if (dateInput) {
        dateInput.value = activeBurnedDate;
    }
    const dateLabel = document.getElementById('burned-modal-date-label');
    if (dateLabel) {
        dateLabel.innerText = (activeBurnedDate === getTodayDateStr()) ? '（今天）' : '';
    }

    document.getElementById('burned-input-val').value = current;
    document.getElementById('burned-time-input-val').value = currentTime;
    document.getElementById('burned-setup-modal').style.display = 'flex';
};

window.changeBurnedModalDate = function(newDate) {
    if (!newDate) return;
    activeBurnedDate = newDate;
    if (!dailyData[activeBurnedDate]) {
        dailyData[activeBurnedDate] = { water: 0, weight: userProfile.weight || 70, burned: 0, burnedTime: 0 };
    }
    const current = dailyData[activeBurnedDate].burned || 0;
    const currentTime = dailyData[activeBurnedDate].burnedTime || 0;
    document.getElementById('burned-input-val').value = current;
    document.getElementById('burned-time-input-val').value = currentTime;
    
    const dateLabel = document.getElementById('burned-modal-date-label');
    if (dateLabel) {
        dateLabel.innerText = (activeBurnedDate === getTodayDateStr()) ? '（今天）' : '';
    }
};

window.closeBurnedModal = function() {
    document.getElementById('burned-setup-modal').style.display = 'none';
};

window.addBurnedKcal = function(amount, time = 0) {
    const input = document.getElementById('burned-input-val');
    const current = parseInt(input.value) || 0;
    input.value = current + amount;
    
    const timeInput = document.getElementById('burned-time-input-val');
    const currentTime = parseInt(timeInput.value) || 0;
    timeInput.value = currentTime + time;
};

window.confirmBurnedEdit = function() {
    const val = document.getElementById('burned-input-val').value;
    const timeVal = document.getElementById('burned-time-input-val').value;
    if (val !== null && val.trim() !== '' && !isNaN(val)) {
        if (!dailyData[activeBurnedDate]) {
            dailyData[activeBurnedDate] = { water: 0, weight: userProfile.weight || 70, burned: 0, burnedTime: 0 };
        }
        dailyData[activeBurnedDate].burned = Math.max(0, parseInt(val) || 0);
        dailyData[activeBurnedDate].burnedTime = Math.max(0, parseInt(timeVal) || 0);
        
        setAndSync('fitness_daily', JSON.stringify(dailyData));
        if (typeof triggerAutoSync === 'function') triggerAutoSync();
        
        if (activeBurnedDate === getTodayDateStr()) {
            updateDailyData();
        }
        if (typeof selectedLogDate !== 'undefined' && activeBurnedDate === selectedLogDate) {
            renderWorkout();
        }
    }
    closeBurnedModal();
};

window.promptEditWorkoutTime = function() {
    promptEditBurned(selectedLogDate);
};

// Info Modals
function showInfo(type) {
    const title = document.getElementById('info-modal-title');
    const content = document.getElementById('info-modal-content');
    
    if (type === 'bmi') {
        title.innerHTML = '<i class="fa-solid fa-weight-scale" style="color: var(--accent-primary); margin-right: 8px;"></i>BMI 計算公式';
        content.innerHTML = `
            <p style="margin-bottom: 8px;"><strong>計算公式：</strong></p>
            <p style="background: var(--bg-main); padding: 12px; border-radius: 8px; font-family: monospace; text-align: center; margin-bottom: 16px;">
                BMI = 體重(kg) / (身高(m) × 身高(m))
            </p>
            <p style="margin-bottom: 8px;"><strong>健康範圍參考：</strong></p>
            <ul style="padding-left: 20px; line-height: 1.6; font-size: 14px; margin-bottom: 12px;">
                <li>體重過輕: BMI < 18.5</li>
                <li>健康體重: 18.5 ≦ BMI < 24.0</li>
                <li>過重範圍: 24.0 ≦ BMI < 27.0</li>
                <li>肥胖警訊: BMI ≧ 27.0</li>
            </ul>
            <p style="font-size: 13px; color: var(--text-muted); line-height: 1.5; background: rgba(255, 184, 108, 0.1); padding: 8px; border-radius: 8px; border-left: 3px solid #ffb86c;">
                <i class="fa-solid fa-circle-info" style="margin-right: 4px;"></i> <strong>性別與 BMI：</strong><br>
                成人的 BMI 健康標準是<strong>不分性別</strong>的喔！不過，因為 BMI 無法分辨肌肉與脂肪的比例，男女性在同樣的 BMI 下，體脂率可能會有很大差異，因此建議搭配體脂率一起參考會更準確！
            </p>
        `;
    }

    if (type === 'status') {
        title.innerHTML = '<i class="fa-solid fa-chart-pie" style="color: var(--accent-primary); margin-right: 8px;"></i>達標判定邏輯';
        content.innerHTML = `<p style="margin-bottom: 8px;"><strong>飲食紀錄達標判定標準：</strong></p><p style="font-size: 14px; line-height: 1.6; margin-bottom: 12px;">系統會將您「單日的總攝取熱量」與「每日建議攝取目標」進行比對，判斷該日的達標狀況：</p><ul style="padding-left: 20px; line-height: 1.6; font-size: 14px; margin-bottom: 12px;"><li><span style="color: #f39c12;">■ 嚴重不足</span>：攝取量 ＜ 85%</li><li><span style="color: #f6e58d;">■ 不足</span>：攝取量在 85% ~ 95% 之間</li><li><span style="color: #1dd1a1;">■ 達標</span>：攝取量在 95% ~ 105% 之間 (±5%)</li><li><span style="color: #ff7675;">■ 超標</span>：攝取量在 105% ~ 115% 之間</li><li><span style="color: #d63031;">■ 嚴重超標</span>：攝取量 ＞ 115%</li></ul>`;
    }

    if (type === 'water') {
        title.innerHTML = '<i class="fa-solid fa-droplet" style="color: var(--accent-secondary); margin-right: 8px;"></i>飲水建議';
        content.innerHTML = `
            <p>每日建議飲水量 <strong style="color: var(--accent-secondary); font-size: 16px;">${TARGET_WATER} ml</strong></p>
            <div style="background: var(--bg-main); padding: 12px; border-radius: 8px; margin-top: 16px; font-size: 13px;">
                <p style="margin-bottom: 4px;"><strong>計算公式：</strong></p>
                <p>體重 ${userProfile.weight} kg * 35 ml = <strong>${TARGET_WATER} ml</strong></p>
            </div>
            <p style="margin-top: 12px; color: var(--text-muted); font-size: 12px;">* 建議分次小口飲用，若流汗多可適度增加。</p>
        `;
    } else if (type === 'burned') {
        title.innerHTML = '<i class="fa-solid fa-fire" style="color: #ff9ff3; margin-right: 8px;"></i>運動消耗紀錄';
        content.innerHTML = `
            <p><strong>這僅為純打卡紀錄，不影響每日可吃熱量上限。</strong></p>
            <div style="background: var(--bg-main); padding: 12px; border-radius: 8px; margin-top: 16px; font-size: 13px; line-height: 1.5;">
                <p style="color: #ffb86c; font-weight: 600; margin-bottom: 8px;"><i class="fa-solid fa-triangle-exclamation"></i> 為什麼不增加可吃熱量？</p>
                <p>因為你的「TDEE 每日總消耗」已經包含了你選擇的<strong>活動係數</strong> (例如每週運動 3 次)。如果運動後又額外增加攝取熱量，會導致<strong>重複計算 (Double Counting)</strong>，破壞熱量缺口哦！</p>
            </div>
            <p style="margin-top: 12px; color: var(--text-muted); font-size: 12px;">* 請直接照著「剩餘 kcal」安心吃，有去運動就來這裡記上一筆即可！</p>
        `;
    } else if (type === 'cals') {
        let bmr = calcBMR();

        let bmrFormula = '';
        let genderConstant = userProfile.gender === 'male' ? '+ 5 (男性常數)' : '- 161 (女性常數)';
        let constantVal = userProfile.gender === 'male' ? '+ 5' : '- 161';
        let tdee = calcTDEE();
        bmrFormula = `
            <div style="color: var(--text-muted); font-size: 12px; margin-bottom: 6px; line-height: 1.5;">
                <span style="color: var(--text-main);">10</span> × 體重(kg) + <span style="color: var(--text-main);">6.25</span> × 身高(cm) - <span style="color: var(--text-main);">5</span> × 年齡 <span style="color: var(--text-main);">${genderConstant}</span>
            </div>
            <div>
                10 * <span style="color: var(--accent-secondary); font-weight: bold;">${userProfile.weight}</span> + 6.25 * <span style="color: var(--accent-secondary); font-weight: bold;">${userProfile.height}</span> - 5 * <span style="color: var(--accent-secondary); font-weight: bold;">${userProfile.age}</span> <span style="color: var(--accent-secondary); font-weight: bold;">${constantVal}</span> = <strong>${Math.round(bmr)}</strong>
            </div>
        `;


        let g = userProfile.goal || 'maintain';
        if (g.startsWith('bulk') || g === 'gain') g = 'bulk';
        else if (g.startsWith('cut') || g === 'lose') g = 'cut';
        else if (g.startsWith('recomp')) g = 'recomp';
        else g = 'maintain';

        const cfg = GOAL_CONFIGS.find(item => item.id === g) || GOAL_CONFIGS[2];
        const percent = getGoalAdjustmentPercent(g);
        const sign = percent > 0 ? `+${percent}%` : `${percent}%`;
        const goalText = `${cfg.icon} ${cfg.name} (${sign})`;
        let targetCalText = `${Math.round(tdee)} * ${(1 + percent / 100).toFixed(2)} (${sign}) = <strong>${TARGET_CALS} kcal</strong>`;

        let minCals = (userProfile.gender === 'female') ? 1200 : 1500;
        if (TARGET_CALS === minCals) {
            targetCalText += ` <br><span style="color:#ff6b6b; font-size:11px;">(已觸發最低安全熱量防護 ${minCals} kcal)</span>`;
        }

        const activeDate = selectedLogDate || getTodayDateStr();
        const activeDayTar = getDayTargets(activeDate);
        let restSection = '';
        if (activeDayTar.isRest) {
            restSection = `
                <div style="background: rgba(255, 159, 67, 0.12); border: 1px solid rgba(255, 159, 67, 0.3); padding: 12px; border-radius: 8px; font-size: 13px; margin-bottom: 12px;">
                    <p style="margin-bottom: 6px; color: #ff9f43; font-weight: 600;"><i class="fa-solid fa-bed"></i> 🛌 當前模式：休息日 (碳循環)</p>
                    <p style="color: var(--text-muted); margin-bottom: 4px;">休息日依據目標調整熱量 (${getRestDayPercent(userProfile.goal) > 0 ? '+' : ''}${getRestDayPercent(userProfile.goal)}%)，蛋白質降 12% (×0.88)、脂肪維持不變，差額由碳水化合物調整：</p>
                    <p>${Math.round(tdee)} × ${(1 + getRestDayPercent(userProfile.goal) / 100).toFixed(2)} = <strong>${activeDayTar.cals} kcal</strong></p>
                    ${activeDayTar.cals === minCals ? `<p style="color:#ff6b6b; font-size:11px; margin-top:2px;">(已觸發最低安全熱量防護 ${minCals} kcal)</p>` : ''}
                </div>
            `;
        }

        title.innerHTML = '<i class="fa-solid fa-calculator" style="color: var(--accent-primary); margin-right: 8px;"></i>目標熱量說明';
        content.innerHTML = `
            <div style="max-height: 60vh; overflow-y: auto; padding-right: 4px;">
                ${restSection}
                <div style="background: var(--bg-main); padding: 12px; border-radius: 8px; font-size: 13px; margin-bottom: 12px;">
                    <p style="margin-bottom: 6px; color: var(--accent-primary); font-weight: 600;">STEP 1: 基礎代謝率 (BMR)</p>
                    <p style="color: var(--text-muted); margin-bottom: 4px;">維持生命所需的最低熱量消耗。使用 Mifflin-St Jeor 公式：</p>
                    <p>${bmrFormula}</p>
                </div>
                
                <div style="background: var(--bg-main); padding: 12px; border-radius: 8px; font-size: 13px; margin-bottom: 12px;">
                    <p style="margin-bottom: 6px; color: var(--accent-primary); font-weight: 600;">STEP 2: 每日總消耗熱量 (TDEE)</p>
                    <p style="color: var(--text-muted); margin-bottom: 4px;">BMR 乘上活動係數得出每日總消耗熱量。</p>
                    <p>${Math.round(bmr)} * ${userProfile.activity} (活動係數) = <strong>${Math.round(tdee)} kcal</strong></p>
                </div>

                <div style="background: var(--bg-main); padding: 12px; border-radius: 8px; font-size: 13px; margin-bottom: 12px;">
                    <p style="margin-bottom: 6px; color: var(--accent-primary); font-weight: 600;">STEP 3: 訓練日目標熱量</p>
                    <p style="color: var(--text-muted); margin-bottom: 4px;">根據目標調整總熱量：${goalText}</p>
                    <p>${targetCalText}</p>
                </div>
            </div>
        `;
    } else if (type === 'macros' || type === 'protein_guide' || type === 'protein') {
        const initialPage = (type === 'protein_guide' || type === 'protein') ? 3 : 1;
        let proMultiplier = 1.8;
        let fatMultiplier = 1.0;
        let bmr = calcBMR();
        let tdee = calcTDEE();

        let g = userProfile.goal || 'maintain';
        if (g.startsWith('bulk') || g === 'gain') g = 'bulk';
        else if (g.startsWith('cut') || g === 'lose') g = 'cut';
        else if (g.startsWith('recomp')) g = 'recomp';
        else g = 'maintain';

        const cfg = GOAL_CONFIGS.find(item => item.id === g) || GOAL_CONFIGS[2];
        const percent = getGoalAdjustmentPercent(g);
        const sign = percent > 0 ? `+${percent}%` : `${percent}%`;
        const calDiff = Math.round(tdee * (percent / 100));
        const diffStr = calDiff > 0 ? `+${calDiff}` : `${calDiff}`;
        const goalText = `${cfg.icon} ${cfg.name} (${sign} / 約 ${diffStr} kcal)`;

        proMultiplier = cfg.defaultPro;
        if (userProfile.customProMultiplier) proMultiplier = userProfile.customProMultiplier;

        const activeDate = selectedLogDate || getTodayDateStr();
        const activeDayTar = getDayTargets(activeDate);
        let restMacroNote = '';
        let displayCals = TARGET_CALS;
        let displayPro = TARGET_PRO;
        let displayFat = TARGET_FAT;
        let displayCarb = TARGET_CARB;

        if (activeDayTar.isRest) {
            displayCals = activeDayTar.cals;
            displayPro = activeDayTar.pro;
            displayFat = activeDayTar.fat;
            displayCarb = activeDayTar.carb;
            const carbDiff = TARGET_CARB - activeDayTar.carb;
            restMacroNote = `
                <div style="background: rgba(255, 159, 67, 0.12); border: 1px solid rgba(255, 159, 67, 0.3); padding: 10px 12px; border-radius: 8px; margin-bottom: 12px; font-size: 12px;">
                    <span style="color: #ff9f43; font-weight: 600;"><i class="fa-solid fa-bed"></i> 休息日碳循環生效中</span>
                    <p style="color: var(--text-muted); margin-top: 4px; line-height: 1.4;">
                        總熱量降至 <strong>${activeDayTar.cals} kcal</strong> (TDEE ${getRestDayPercent(userProfile.goal) > 0 ? '+' : (getRestDayPercent(userProfile.goal) < 0 ? '−' : '±')} ${Math.abs(getRestDayPercent(userProfile.goal))}%)。<br>
                        蛋白質降 12% (${TARGET_PRO}g × 0.88 = <strong>${displayPro}g</strong>)、脂肪維持不變，剩餘熱量差額由碳水化合物調整（碳水減少約 <strong>${carbDiff}g</strong>）。
                    </p>
                </div>
            `;
        }

        const uWeight = userProfile.weight || 70;
        const pro16 = Math.round(uWeight * 1.6);
        const pro18 = Math.round(uWeight * 1.8);
        const pro21 = Math.round(uWeight * 2.1);
        const pro12 = Math.round(uWeight * 1.2);
        const pro10 = Math.round(uWeight * 1.0);

        title.innerHTML = `
            <div style="display: flex; flex-direction: column;">
                <div><i class="fa-solid fa-calculator" style="color: var(--accent-primary); margin-right: 8px;"></i>目標營養素說明</div>
                <div style="font-size: 12px; color: var(--text-muted); font-weight: normal; margin-top: 2px;">${goalText}</div>
            </div>
        `;
        content.innerHTML = `
            <div id="macro-swipe-area">
                <div style="display: flex; background: var(--bg-main); padding: 3px; border-radius: 10px; margin-bottom: 10px; border: 1px solid var(--card-border); gap: 2px; position: sticky; top: 0; z-index: 3;">
                    <button type="button" id="macro-tab-btn-1" onclick="switchInfoSubPage(1)" style="flex: 1; border: none; background: var(--accent-primary); color: #fff; font-size: 11.5px; font-weight: 600; padding: 6px 4px; border-radius: 8px; cursor: pointer; transition: all 0.2s; white-space: nowrap;">
                        1. 目標計算
                    </button>
                    <button type="button" id="macro-tab-btn-2" onclick="switchInfoSubPage(2)" style="flex: 1; border: none; background: transparent; color: var(--text-muted); font-size: 11.5px; font-weight: 600; padding: 6px 4px; border-radius: 8px; cursor: pointer; transition: all 0.2s; white-space: nowrap;">
                        2. 設定指南
                    </button>
                    <button type="button" id="macro-tab-btn-3" onclick="switchInfoSubPage(3)" style="flex: 1; border: none; background: transparent; color: var(--text-muted); font-size: 11.5px; font-weight: 600; padding: 6px 4px; border-radius: 8px; cursor: pointer; transition: all 0.2s; white-space: nowrap;">
                        3. 蛋白質底線
                    </button>
                </div>

                <!-- Page 1: 三大營養素分配 -->
                <div id="macro-subpage-1">
                    <div style="max-height: 48vh; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-right: 2px;">
                        ${restMacroNote}
                        <div style="background: var(--bg-main); padding: 12px; border-radius: 8px; font-size: 13px;">
                            <p style="margin-bottom: 6px; color: var(--accent-primary); font-weight: 600;">三大營養素分配</p>
                            <p style="color: var(--text-muted); margin-bottom: 8px;">以體重為基準計算蛋白質與脂肪，並用碳水填滿剩餘熱量。</p>
                            
                            <p style="margin-bottom: 4px;"><strong>蛋白質 (每公斤體重 * ${proMultiplier}g${activeDayTar.isRest ? ' × 0.88' : ''})</strong> <span style="color:var(--text-muted); font-size:11px; margin-left: 4px;">(1g = 4 kcal)</span></p>
                            <p style="margin-bottom: 4px; color: var(--text-muted); font-size: 12px;">${userProfile.weight} kg * ${proMultiplier}${activeDayTar.isRest ? ' * 0.88 (休息日 -12%)' : ''}</p>
                            <p style="margin-bottom: 8px; text-align: right;">= <strong style="color: var(--pro-color);">${displayPro} g</strong> <span style="color:var(--text-muted); font-size:11px;">(${displayPro * 4} kcal)</span></p>
                            
                            <p style="margin-bottom: 4px;"><strong>脂肪 (每公斤體重 * ${fatMultiplier}g)</strong> <span style="color:var(--text-muted); font-size:11px; margin-left: 4px;">(1g = 9 kcal)</span></p>
                            <p style="margin-bottom: 4px; color: var(--text-muted); font-size: 12px;">${userProfile.weight} kg * ${fatMultiplier}</p>
                            <p style="margin-bottom: 8px; text-align: right;">= <strong style="color: var(--fat-color);">${displayFat} g</strong> <span style="color:var(--text-muted); font-size:11px;">(${displayFat * 9} kcal)</span></p>
                            
                            <p style="margin-bottom: 4px;"><strong>碳水 (熱量填滿)</strong> <span style="color:var(--text-muted); font-size:11px; margin-left: 4px;">(1g = 4 kcal)</span></p>
                            <p style="margin-bottom: 4px; font-size: 11px;">(${displayCals} - 蛋白質熱量 - 脂肪熱量) ÷ 4</p>
                            <p style="margin-bottom: 4px; color: var(--text-muted); font-size: 12px;">${userProfile.weight} kg * <span style="color: var(--carb-color); font-weight: 600;">(${userProfile.weight ? (displayCarb / userProfile.weight).toFixed(1) : 0})</span></p>
                            <p style="margin-bottom: 4px; text-align: right;">= <strong style="color: var(--carb-color);">${displayCarb} g</strong> <span style="color:var(--text-muted); font-size:11px;">(${displayCarb * 4} kcal)</span></p>
                        </div>
                    </div>

                    <div style="margin-top: 10px;">
                        <button type="button" onclick="switchInfoSubPage(2)" style="background: rgba(29, 209, 161, 0.12); border: 1px solid rgba(29, 209, 161, 0.35); color: var(--accent-primary); font-size: 13px; font-weight: 600; padding: 10px 16px; border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; width: 100%; justify-content: center;">
                            <i class="fa-solid fa-book-open"></i> 下一頁：三大營養素設定指南與時機 →
                        </button>
                    </div>
                </div>

                <!-- Page 2: 設定指南與時機 -->
                <div id="macro-subpage-2" style="display: none;">
                    <div style="max-height: 48vh; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-right: 2px;">
                        <div style="background: var(--bg-main); padding: 12px; border-radius: 10px; font-size: 12px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                                <span style="color: var(--accent-primary); font-weight: 700; font-size: 13px;"><i class="fa-solid fa-sliders" style="margin-right: 5px;"></i>三大營養素設定指南</span>
                                <span style="font-size: 11px; color: var(--text-muted); background: rgba(255,255,255,0.06); padding: 2px 7px; border-radius: 6px;">單位：g / kg 體重</span>
                            </div>

                            <!-- 碳水 -->
                            <div style="background: rgba(251, 191, 36, 0.07); border-left: 3px solid var(--carb-color); padding: 8px 10px; border-radius: 6px; margin-bottom: 8px;">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                    <strong style="color: var(--carb-color); font-size: 12.5px;">碳水化合物</strong>
                                    <span style="color: var(--text-muted); font-size: 11px;">1g = 4 kcal</span>
                                </div>
                                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; text-align: center;">
                                    <div style="background: rgba(0,0,0,0.2); padding: 4px 2px; border-radius: 5px; white-space: nowrap;">
                                        <div style="font-size: 10px; color: var(--text-muted);">增肌</div>
                                        <div style="font-weight: 700; color: var(--text-main); font-size: 12px;">4.0–6.0</div>
                                    </div>
                                    <div style="background: rgba(0,0,0,0.2); padding: 4px 2px; border-radius: 5px; white-space: nowrap;">
                                        <div style="font-size: 10px; color: var(--text-muted);">維持</div>
                                        <div style="font-weight: 700; color: var(--text-main); font-size: 12px;">3.0–4.5</div>
                                    </div>
                                    <div style="background: rgba(0,0,0,0.2); padding: 4px 2px; border-radius: 5px; white-space: nowrap;">
                                        <div style="font-size: 10px; color: var(--text-muted);">減脂</div>
                                        <div style="font-weight: 700; color: var(--text-main); font-size: 12px;">2.0–3.5</div>
                                    </div>
                                </div>
                                <div style="color: #ff6b81; font-size: 11px; margin-top: 5px;">⚠️ 低於 2.0–2.5 g/kg 容易掉力量與訓練表現</div>
                            </div>

                            <!-- 蛋白質 -->
                            <div style="background: rgba(56, 189, 248, 0.07); border-left: 3px solid var(--pro-color); padding: 8px 10px; border-radius: 6px; margin-bottom: 8px;">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                    <strong style="color: var(--pro-color); font-size: 12.5px;">蛋白質</strong>
                                    <span style="color: var(--text-muted); font-size: 11px;">1g = 4 kcal</span>
                                </div>
                                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; text-align: center;">
                                    <div style="background: rgba(0,0,0,0.2); padding: 4px 2px; border-radius: 5px; white-space: nowrap;">
                                        <div style="font-size: 10px; color: var(--text-muted);">增肌</div>
                                        <div style="font-weight: 700; color: var(--text-main); font-size: 12px;">1.6–2.0</div>
                                    </div>
                                    <div style="background: rgba(0,0,0,0.2); padding: 4px 2px; border-radius: 5px; white-space: nowrap;">
                                        <div style="font-size: 10px; color: var(--text-muted);">維持</div>
                                        <div style="font-weight: 700; color: var(--text-main); font-size: 12px;">1.6–1.8</div>
                                    </div>
                                    <div style="background: rgba(0,0,0,0.2); padding: 4px 2px; border-radius: 5px; white-space: nowrap;">
                                        <div style="font-size: 10px; color: var(--text-muted);">減脂</div>
                                        <div style="font-weight: 700; color: var(--text-main); font-size: 12px;">2.0–2.2</div>
                                    </div>
                                </div>
                            </div>

                            <!-- 脂肪 -->
                            <div style="background: rgba(167, 139, 250, 0.07); border-left: 3px solid var(--fat-color); padding: 8px 10px; border-radius: 6px; margin-bottom: 12px;">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                    <strong style="color: var(--fat-color); font-size: 12.5px;">脂肪</strong>
                                    <span style="color: var(--text-muted); font-size: 11px;">1g = 9 kcal</span>
                                </div>
                                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; text-align: center;">
                                    <div style="background: rgba(0,0,0,0.2); padding: 4px 2px; border-radius: 5px; white-space: nowrap;">
                                        <div style="font-size: 10px; color: var(--text-muted);">增肌</div>
                                        <div style="font-weight: 700; color: var(--text-main); font-size: 12px;">0.8–1.0</div>
                                    </div>
                                    <div style="background: rgba(0,0,0,0.2); padding: 4px 2px; border-radius: 5px; white-space: nowrap;">
                                        <div style="font-size: 10px; color: var(--text-muted);">維持</div>
                                        <div style="font-weight: 700; color: var(--text-main); font-size: 12px;">0.8–1.0</div>
                                    </div>
                                    <div style="background: rgba(0,0,0,0.2); padding: 4px 2px; border-radius: 5px; white-space: nowrap;">
                                        <div style="font-size: 10px; color: var(--text-muted);">減脂</div>
                                        <div style="font-weight: 700; color: var(--text-main); font-size: 12px;">0.6–0.8</div>
                                    </div>
                                </div>
                                <div style="color: var(--text-muted); font-size: 11px; margin-top: 5px;">💡 底線 &gt;0.5；增肌吃不下澱粉可微調至 1.1–1.3 補熱量</div>
                            </div>

                            <!-- 分配與時機 -->
                            <div style="border-top: 1px solid var(--card-border); padding-top: 10px;">
                                <div style="color: var(--accent-primary); font-weight: 700; font-size: 13px; margin-bottom: 8px;"><i class="fa-regular fa-clock" style="margin-right: 5px;"></i>分配與時機</div>
                                <div style="display: flex; flex-direction: column; gap: 6px; font-size: 11.5px; line-height: 1.5;">
                                    <div style="background: rgba(255,255,255,0.03); padding: 6px 8px; border-radius: 6px;">
                                        <strong style="color: var(--accent-primary);">1. 計算順序</strong>：定總熱量 → 鎖定蛋白質與脂肪 → 剩餘全給碳水
                                    </div>
                                    <div style="background: rgba(255,255,255,0.03); padding: 6px 8px; border-radius: 6px;">
                                        <strong style="color: var(--accent-primary);">2. 碳水調度</strong>：階段區間內，訓練日/高活動靠上限，休息日/久坐靠下限
                                    </div>
                                    <div style="background: rgba(255,255,255,0.03); padding: 6px 8px; border-radius: 6px;">
                                        <div style="margin-bottom: 4px;"><strong style="color: var(--accent-primary);">3. 訓練窗口</strong> <span style="color: var(--text-muted); font-size: 10.5px;">(減脂期將 60–70% 碳水集中於此守住力量)</span></div>
                                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
                                            <div style="background: rgba(0,0,0,0.2); padding: 4px 6px; border-radius: 5px; white-space: nowrap;">
                                                <div style="font-size: 10px; color: var(--text-muted);">練前 1–2h 補碳</div>
                                                <div style="font-weight: 700; color: var(--carb-color);">0.5–1.0 <span style="font-weight: normal; font-size: 10.5px; color: var(--text-muted);">(${Math.round(uWeight * 0.5)}–${Math.round(uWeight * 1.0)}g)</span></div>
                                            </div>
                                            <div style="background: rgba(0,0,0,0.2); padding: 4px 6px; border-radius: 5px; white-space: nowrap;">
                                                <div style="font-size: 10px; color: var(--text-muted);">練後 2h 內補碳</div>
                                                <div style="font-weight: 700; color: var(--carb-color);">1.0–1.2 <span style="font-weight: normal; font-size: 10.5px; color: var(--text-muted);">(${Math.round(uWeight * 1.0)}–${Math.round(uWeight * 1.2)}g)</span></div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div style="margin-top: 10px; display: flex; gap: 8px;">
                        <button type="button" onclick="switchInfoSubPage(1)" style="flex: 1; background: transparent; border: 1px solid var(--card-border); color: var(--text-muted); font-size: 12px; font-weight: 600; padding: 9px 10px; border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                            <i class="fa-solid fa-arrow-left"></i> 上一頁
                        </button>
                        <button type="button" onclick="switchInfoSubPage(3)" style="flex: 1.3; background: rgba(56, 189, 248, 0.12); border: 1px solid rgba(56, 189, 248, 0.3); color: #38bdf8; font-size: 12px; font-weight: 600; padding: 9px 10px; border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                            下一頁：蛋白質底線 →
                        </button>
                    </div>
                </div>

                <!-- Page 3: 蛋白質底線與合成週期 (不拆分) -->
                <div id="macro-subpage-3" style="display: none;">
                    <div style="max-height: 48vh; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-right: 2px;">
                        <div style="background: var(--bg-main); padding: 12px; border-radius: 8px; font-size: 13px;">
                            <p style="margin-bottom: 6px; color: var(--accent-primary); font-weight: 600;"><i class="fa-solid fa-shield-halved" style="margin-right: 4px;"></i>蛋白質安全底線表 (${uWeight} kg)</p>
                            <p style="color: var(--text-muted); font-size: 11px; margin-bottom: 10px; line-height: 1.4;">放假、休息日或少吃一餐時，依此對照肌肉保護與生長狀態：</p>
                            
                            <div style="display: flex; flex-direction: column; gap: 6px;">
                                <div style="background: rgba(29, 209, 161, 0.08); border-left: 3px solid #1dd1a1; padding: 6px 10px; border-radius: 4px;">
                                    <div style="display: flex; justify-content: space-between; align-items: baseline;">
                                        <span style="font-weight: 600; color: #1dd1a1; font-size: 12px;">🟢 完美達標區 (1.8~2.1g)</span>
                                        <strong style="color: var(--text-main); font-size: 13px;">${pro18}g ~ ${pro21}g</strong>
                                    </div>
                                    <p style="color: var(--text-muted); font-size: 11px; margin: 2px 0 0;">100% 滿分修復，肌肉合成最大化，飽足感極佳。</p>
                                </div>

                                <div style="background: rgba(251, 191, 36, 0.08); border-left: 3px solid #f59e0b; padding: 6px 10px; border-radius: 4px;">
                                    <div style="display: flex; justify-content: space-between; align-items: baseline;">
                                        <span style="font-weight: 600; color: #f59e0b; font-size: 12px;">🟡 安全緩衝區 (1.6~1.8g) ★</span>
                                        <strong style="color: var(--text-main); font-size: 13px;">${pro16}g ~ ${pro18}g</strong>
                                    </div>
                                    <p style="color: var(--text-muted); font-size: 11px; margin: 2px 0 0;">黃金及格線！只要達到 <strong>${pro16}g</strong>，肌肉完全不掉（約 90% 效果）。</p>
                                </div>

                                <div style="background: rgba(255, 159, 67, 0.08); border-left: 3px solid #ff9f43; padding: 6px 10px; border-radius: 4px;">
                                    <div style="display: flex; justify-content: space-between; align-items: baseline;">
                                        <span style="font-weight: 600; color: #ff9f43; font-size: 12px;">🟠 微幅打折區 (1.2~1.5g)</span>
                                        <strong style="color: var(--text-main); font-size: 13px;">${pro12}g ~ ${pro16 - 1}g</strong>
                                    </div>
                                    <p style="color: var(--text-muted); font-size: 11px; margin: 2px 0 0;">足夠基本機能不掉肉，但沒享受到昨天重訓增肌紅利，晚上較易餓。</p>
                                </div>

                                <div style="background: rgba(255, 107, 129, 0.08); border-left: 3px solid #ff6b81; padding: 6px 10px; border-radius: 4px;">
                                    <div style="display: flex; justify-content: space-between; align-items: baseline;">
                                        <span style="font-weight: 600; color: #ff6b81; font-size: 12px;">🔴 肌肉流失警戒區 (&lt;1.0g)</span>
                                        <strong style="color: #ff6b81; font-size: 13px;">&lt; ${pro10}g</strong>
                                    </div>
                                    <p style="color: var(--text-muted); font-size: 11px; margin: 2px 0 0;">赤字下可能開始分解肌肉當能量，代謝下降，務必用乳清或豆漿補足！</p>
                                </div>
                            </div>
                        </div>

                        <div style="background: var(--bg-main); padding: 12px; border-radius: 8px; font-size: 13px; margin-top: 10px;">
                            <p style="margin-bottom: 6px; color: var(--accent-primary); font-weight: 600;"><i class="fa-solid fa-clock-rotate-left" style="margin-right: 4px;"></i>練後肌肉合成（MPS）生理週期</p>
                            <div style="display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: var(--text-muted); line-height: 1.4;">
                                <div>⚡ <strong>0 ～ 24 小時</strong>：最高峰期 (+50%~100%)，蛋白質吸收修復主力。</div>
                                <div>📉 <strong>24 ～ 36 小時</strong>：收尾緩降期 (+20%~30%)，仍高於平日基準線。</div>
                                <div>💤 <strong>36 ～ 48 小時</strong>：修復週期完成，回歸平日平靜基線。</div>
                            </div>
                        </div>
                    </div>

                    <div style="margin-top: 10px; display: flex; gap: 8px;">
                        <button type="button" onclick="switchInfoSubPage(2)" style="flex: 1; background: transparent; border: 1px solid var(--card-border); color: var(--text-muted); font-size: 12px; font-weight: 600; padding: 9px 10px; border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                            <i class="fa-solid fa-arrow-left"></i> 上一頁：設定指南
                        </button>
                        <button type="button" onclick="switchInfoSubPage(1)" style="flex: 1; background: rgba(29, 209, 161, 0.12); border: 1px solid rgba(29, 209, 161, 0.35); color: var(--accent-primary); font-size: 12px; font-weight: 600; padding: 9px 10px; border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                            回到第 1 頁
                        </button>
                    </div>
                </div>
            </div>
        `;
        setTimeout(() => {
            switchInfoSubPage(initialPage);
            const swipeEl = document.getElementById('macro-swipe-area');
            if (swipeEl) {
                let startX = 0, startY = 0;
                swipeEl.addEventListener('touchstart', (e) => {
                    startX = e.touches[0].clientX;
                    startY = e.touches[0].clientY;
                }, { passive: true });
                swipeEl.addEventListener('touchend', (e) => {
                    const dx = e.changedTouches[0].clientX - startX;
                    const dy = e.changedTouches[0].clientY - startY;
                    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                        const cur = window._currentInfoSubPage || 1;
                        if (dx < 0 && cur < 3) switchInfoSubPage(cur + 1);
                        else if (dx > 0 && cur > 1) switchInfoSubPage(cur - 1);
                    }
                }, { passive: true });
            }
        }, 0);
    }
    
    document.getElementById('info-modal').classList.remove('hidden');
}

function closeInfoModal() {
    document.getElementById('info-modal').classList.add('hidden');
}

window.switchInfoSubPage = function(pageNum) {
    window._currentInfoSubPage = pageNum;
    [1, 2, 3].forEach(n => {
        const p = document.getElementById(`macro-subpage-${n}`);
        const b = document.getElementById(`macro-tab-btn-${n}`);
        const active = (n === pageNum);
        if (p) p.style.display = active ? 'block' : 'none';
        if (b) {
            b.style.background = active ? 'var(--accent-primary)' : 'transparent';
            b.style.color = active ? '#fff' : 'var(--text-muted)';
        }
    });
};

// Logs Rendering
function getDayStatus(dateStr) {
    // Returns: 'none' | 'low' | 'severe_low' | 'ok' | 'over' | 'severe_over'
    const isFuture = dateStr > getTodayDateStr();
    if (isFuture) return 'none';
    const dayLogs = logs.filter(log => (log.date || getTodayDateStr()) === dateStr);
    if (dayLogs.length === 0) return 'none';
    const dayCals = dayLogs.reduce((s, l) => s + (l.cal || 0), 0);
    if (dayCals === 0) return 'none';
    const dayTar = getDayTargets(dateStr);
    const ratio = dayTar.cals > 0 ? (dayCals / dayTar.cals) : 0;
    if (ratio >= 0.90 && ratio <= 1.10) return 'ok';
    if (ratio > 1.15) return 'severe_over';
    if (ratio > 1.10) return 'over';
    if (ratio < 0.85) return 'severe_low';
    return 'low';
}

function getWorkoutDayStatus(dateStr) {
    // Returns: 'none' | 'pending' | 'ok'
    if (!dailyData[dateStr] || !dailyData[dateStr].workouts || dailyData[dateStr].workouts.length === 0) {
        return 'none';
    }
    const wList = dailyData[dateStr].workouts;
    const allCompleted = wList.every(w => isWorkoutCompleted(w));
    return allCompleted ? 'ok' : 'pending';
}

function renderDateStrip() {
    const strips = document.querySelectorAll('.date-strip');
    const baseDate = new Date(selectedLogDate || getTodayDateStr());
    const currentDayOfWeek = baseDate.getDay();
    const days = ['日', '一', '二', '三', '四', '五', '六'];
    
    strips.forEach(strip => {
        const isWorkout = strip.closest('#view-workout') !== null;
        let html = '';
        for (let i = 0; i < 7; i++) {
            const d = new Date(baseDate);
            d.setDate(baseDate.getDate() - currentDayOfWeek + i);
            
            const dateStr = formatDate(d);
            const dayName = (dateStr === getTodayDateStr()) ? '今' : days[i];
            const dateNum = d.getDate();
            
            let dotColor = 'transparent';
            if (isWorkout) {
                const wStatus = getWorkoutDayStatus(dateStr);
                dotColor = wStatus === 'ok' ? '#1dd1a1' : wStatus === 'pending' ? '#ff7675' : 'transparent';
            } else {
                const status = getDayStatus(dateStr);
                if (status === 'ok') {
                    dotColor = '#1dd1a1';
                } else if (status === 'over' || status === 'severe_over') {
                    dotColor = '#ff7675';
                } else if (status === 'low' || status === 'severe_low') {
                    dotColor = '#f6e58d';
                } else {
                    dotColor = 'transparent';
                }
            }
            
            const activeClass = (dateStr === selectedLogDate) ? 'active' : '';
            html += `
                <div class="date-item ${activeClass}" onclick="selectLogDate('${dateStr}')" style="height: 56px; padding-bottom: 4px;">
                    <span style="font-size: 11px;">${dayName}</span>
                    <span style="font-size: 16px; font-weight: 600; margin-top: 2px;">${dateNum}</span>
                    <span style="width: 6px; height: 6px; border-radius: 50%; background: ${dotColor}; margin-top: 3px; display: block;"></span>
                </div>
            `;
        }
        strip.innerHTML = html;
    });
}

function selectLogDate(dateStr) {
    selectedLogDate = dateStr;
    renderDateStrip();
    renderLogs();
    
    const d = new Date(dateStr);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dt = String(d.getDate()).padStart(2, '0');
    document.getElementById('log-view-title').innerText = `飲食紀錄 (${m}/${dt})`;
    
    // Also update workout tab if it's active
    if (typeof restTimerState !== 'undefined' && !restTimerState.running && !restTimerState.ringing) {
        restTimerState.contextLabel = '';
        if (typeof updateRestTimerUI === 'function') updateRestTimerUI();
    }
    renderWorkout();
}

function renderLogs() {
    const container = document.getElementById('all-logs');
    const mealTitleMap = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };
    const mealIconMap = { breakfast: 'icon-breakfast.png', lunch: 'icon-lunch.png', dinner: 'icon-dinner.png', snack: 'icon-snack.png' };
    
    let html = '';

    // Water Log Card
    const waterAmount = (dailyData[selectedLogDate] && dailyData[selectedLogDate].water) ? dailyData[selectedLogDate].water : 0;
    const waterPercent = Math.min((waterAmount / TARGET_WATER) * 100, 100);

    html += `
        <div class="meal-group-card" style="margin-bottom: 16px;">
            <div class="meal-group-header" style="margin-bottom: 12px; align-items: center;">
                <div style="display:flex; align-items:baseline;">
                    <h3><i class="fa-solid fa-droplet" style="color: var(--accent-secondary); margin-right: 8px;"></i>飲水</h3>
                </div>
                <div style="display:flex; align-items:center; gap: 8px;">
                    <button class="btn-icon" style="width:24px;height:24px;font-size:12px;background:var(--bg-main);" onclick="updateLogWater(-250)">-</button>
                    <div class="total-cal" style="color: var(--accent-secondary); font-weight: 600; font-size: 16px; min-width: 80px; text-align: center;">${waterAmount} <span style="font-size:12px; font-weight:normal; color:var(--text-muted);">/ ${TARGET_WATER} ml</span></div>
                    <button class="btn-icon" style="width:24px;height:24px;font-size:12px;background:var(--bg-main);" onclick="updateLogWater(250)">+</button>
                </div>
            </div>
            <div style="height: 8px; background: var(--card-border); border-radius: 4px; overflow: hidden;">
                <div style="height: 100%; background: var(--accent-secondary); width: ${waterPercent}%; border-radius: 4px; transition: width 0.3s;"></div>
            </div>
        </div>
    `;



    if (typeof recalcLogsWithFoodDB === 'function') recalcLogsWithFoodDB(false);
    const curDayTargets = getDayTargets(selectedLogDate);
    const dayLogs = logs.filter(log => (log.date || getTodayDateStr()) === selectedLogDate);
    const dayTotalCals = Math.round(dayLogs.reduce((s, l) => s + (l.cal || 0), 0) * 10) / 10;
    const dayTotalCarb = Math.round(dayLogs.reduce((s, l) => s + (l.carb || 0), 0) * 10) / 10;
    const dayTotalPro = Math.round(dayLogs.reduce((s, l) => s + (l.pro || 0), 0) * 10) / 10;
    const dayTotalFat = Math.round(dayLogs.reduce((s, l) => s + (l.fat || 0), 0) * 10) / 10;
    const summaryText = document.getElementById('logs-summary-text');
    const statusBadge = document.getElementById('logs-status-badge');
    const isToday = (selectedLogDate === getTodayDateStr());
    
    if (summaryText) {
        summaryText.innerHTML = `總攝取：${dayTotalCals.toLocaleString()} <span style="font-size:12px;font-weight:normal;color:var(--text-muted);">/ ${curDayTargets.cals.toLocaleString()} kcal</span>
            <div style="font-size:11px;font-weight:normal;color:var(--text-muted);margin-top:4px;display:flex;gap:6px;white-space:nowrap;">
                <span><b style="color:var(--carb-color);">碳</b> ${dayTotalCarb}<span style="opacity:0.75;">/${curDayTargets.carb}g</span></span>
                <span><b style="color:var(--pro-color);">蛋</b> ${dayTotalPro}<span style="opacity:0.75;">/${curDayTargets.pro}g</span></span>
                <span><b style="color:var(--fat-color);">脂</b> ${dayTotalFat}<span style="opacity:0.75;">/${curDayTargets.fat}g</span></span>
            </div>`;
    }

    const logDayTag = document.getElementById('log-daytype-tag');
    if (logDayTag) {
        if (curDayTargets.isRest) {
            logDayTag.innerHTML = `休息日 <i class="fa-solid fa-arrows-rotate" style="font-size:10px;opacity:0.7;"></i>`;
            logDayTag.style.background = 'rgba(255, 159, 67, 0.14)';
            logDayTag.style.color = '#ff9f43';
            logDayTag.title = '點擊切換為訓練日';
        } else {
            logDayTag.innerHTML = `訓練日 <i class="fa-solid fa-arrows-rotate" style="font-size:10px;opacity:0.7;"></i>`;
            logDayTag.style.background = 'rgba(16, 185, 129, 0.14)';
            logDayTag.style.color = 'var(--accent-primary)';
            logDayTag.title = '點擊切換為休息日';
        }
    }
    
    if (statusBadge) {
        const ratio = curDayTargets.cals > 0 ? (dayTotalCals / curDayTargets.cals) : 0;
        if (dayLogs.length === 0) {
            statusBadge.style.background = 'rgba(128,128,128,0.1)';
            statusBadge.style.color = 'var(--text-muted)';
            statusBadge.innerHTML = `<i class="fa-regular fa-circle" style="font-size:12px;"></i> <span>${isToday ? '今日尚未記錄' : '尚未記錄'}</span>`;
        } else if (ratio >= 0.90 && ratio <= 1.10) {
            statusBadge.style.background = 'rgba(29, 209, 161, 0.15)';
            statusBadge.style.color = 'var(--accent-primary)';
            statusBadge.innerHTML = `<i class="fa-solid fa-circle-check" style="font-size:12px;"></i> <span>${isToday ? '今日已達標' : '已達標'}</span>`;
        } else if (ratio < 0.90) {
            const diff = Math.round((curDayTargets.cals - dayTotalCals) * 10) / 10;
            statusBadge.style.background = 'rgba(251, 191, 36, 0.15)';
            statusBadge.style.color = '#f59e0b';
            statusBadge.innerHTML = `<i class="fa-solid fa-triangle-exclamation" style="font-size:12px;"></i> <span>${isToday ? '熱量未達標' : '未達標'} (-${diff}k)</span>`;
        } else {
            const diff = Math.round((dayTotalCals - curDayTargets.cals) * 10) / 10;
            statusBadge.style.background = 'rgba(255, 107, 129, 0.15)';
            statusBadge.style.color = '#ff6b81';
            statusBadge.innerHTML = `<i class="fa-solid fa-circle-exclamation" style="font-size:12px;"></i> <span>${isToday ? '熱量已超標' : '已超標'} (+${diff}k)</span>`;
        }
    }
    
    // Removing the early return so that empty meal categories are always rendered.


    const grouped = { breakfast: [], lunch: [], dinner: [], snack: [] };
    dayLogs.forEach(log => {
        grouped[log.meal || 'snack'].push(log);
    });

    ['breakfast', 'lunch', 'dinner', 'snack'].forEach(meal => {
        let mealCal = 0;
        let mealCarb = 0;
        let mealPro = 0;
        let mealFat = 0;
        let itemsHTML = '';
        
        if(grouped[meal].length > 0) {
            grouped[meal].forEach(item => {
                    mealCal = Math.round((mealCal + (item.cal || 0)) * 10) / 10;
                    mealCarb = Math.round((mealCarb + (item.carb || 0)) * 10) / 10;
                    mealPro = Math.round((mealPro + (item.pro || 0)) * 10) / 10;
                    mealFat = Math.round((mealFat + (item.fat || 0)) * 10) / 10;
                    
                    if (item.subItems && item.subItems.length > 0) {
                        let subHTML = '';
                        item.subItems.forEach(sub => {
                            let sIconHtml = '🍽️';
                            let sIconStyle = 'width:28px; height:28px; background:var(--bg-main); border-radius:8px; display:flex; align-items:center; justify-content:center; font-size: 14px;';
                            const sBaseName = sub.name.split(' (')[0];
                            const sDbFood = foodDatabase.foods.find(f => f.name.includes(sBaseName));
                            if(sDbFood) {
                                const sCat = foodDatabase.categories.find(c => c.id === sDbFood.categoryId) || { icon: 'fluent-emoji-flat:fork-and-knife-with-plate', color: '#ccc' };
                                const sCatColor = sCat.color || 'var(--accent-primary)';
                                sIconHtml = `<span class="iconify" data-icon="${sDbFood.icon}" style="font-size: 18px;"></span>`;
                                sIconStyle = `width:28px; height:28px; background:${sCatColor}20; border-radius:8px; display:flex; align-items:center; justify-content:center;`;
                            }
                            
                            subHTML += `
                                <div style="display:flex; justify-content:space-between; align-items:center; padding: 8px 12px; background:var(--bg-main); margin-bottom:4px; border-radius:6px;">
                                    <div style="display:flex; align-items:center; gap:8px;">
                                        <div style="${sIconStyle}">${sIconHtml}</div>
                                        <div>
                                            <div style="font-size:13px; font-weight:500;">${sBaseName}</div>
                                            <div style="font-size:10px; color:var(--text-muted);">${sub.grams}g • <span style="color: var(--carb-color);">碳</span>${Math.round(sub.carb*10)/10}g <span style="color: var(--pro-color);">蛋</span>${Math.round(sub.pro*10)/10}g <span style="color: var(--fat-color);">脂</span>${Math.round(sub.fat*10)/10}g</div>
                                        </div>
                                    </div>
                                    <div style="font-size:13px; font-weight:600; color:var(--text-main);">${Math.round(sub.cal*10)/10}kcal</div>
                                </div>
                            `;
                        });

                        itemsHTML += `
                            <div class="meal-item" style="flex-direction:column; align-items:stretch;">
                                <div style="display:flex; align-items:center; cursor:pointer; width:100%;" onclick="toggleSubItems('${item.id}')">
                                    <div class="meal-item-icon" style="background: var(--accent-primary); color: var(--bg-main); font-size:16px;"><i class="fa-solid fa-layer-group"></i></div>
                                    <div class="meal-item-info">
                                        <div class="meal-item-name">${item.name}</div>
                                        <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px; display: flex; gap: 8px; white-space: nowrap;">
                                            <span><span style="color: var(--carb-color); font-weight: bold;">碳</span> ${Math.round(item.carb*10)/10}g</span>
                                            <span><span style="color: var(--pro-color); font-weight: bold;">蛋</span> ${Math.round(item.pro*10)/10}g</span>
                                            <span><span style="color: var(--fat-color); font-weight: bold;">脂</span> ${Math.round(item.fat*10)/10}g</span>
                                        </div>
                                    </div>
                                    <div class="meal-item-cal" style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                                        <span>${Math.round(item.cal*10)/10}kcal</span>
                                        <div style="width:24px; height:24px; display:flex; align-items:center; justify-content:center; color:var(--text-muted);"><i id="chevron-${item.id}" class="fa-solid fa-chevron-down" style="transition: transform 0.3s; font-size:12px;"></i></div>
                                        <button class="btn-icon" style="color: #ff5555; width:28px; height:28px; font-size:14px; background:var(--bg-main);" onclick="event.stopPropagation(); deleteLogItem(${item.id})">
                                            <i class="fa-solid fa-trash"></i>
                                        </button>
                                    </div>
                                </div>
                                <div id="subitems-${item.id}" style="display:none; margin-top:12px; border-top:1px dashed var(--card-border); padding-top:12px;">
                                    ${subHTML}
                                </div>
                            </div>
                        `;
                    } else {
                        let iconHtml = '🍽️';
                        let iconStyle = '';
                        let desc = '1項';
                        if(item.name.includes('(')) {
                            const allMatches = [...item.name.matchAll(/\(([^)]+)\)/g)];
                            if(allMatches.length > 0) {
                                desc = allMatches[allMatches.length - 1][1];
                            }
                        }
                        const baseName = item.name.split(' (')[0];
                        const dbFood = (item.foodId && foodDatabase.foods.find(f => f.id === item.foodId)) || foodDatabase.foods.find(f => f.name.includes(baseName));
                        if(dbFood) {
                            const cat = foodDatabase.categories.find(c => c.id === dbFood.categoryId) || { icon: 'fluent-emoji-flat:fork-and-knife-with-plate', color: '#ccc' };
                            const catColor = cat.color || 'var(--accent-primary)';
                            iconHtml = `<span class="iconify" data-icon="${dbFood.icon}" style="font-size: 24px;"></span>`;
                            iconStyle = `background: ${catColor}20;`;
                        }

                        itemsHTML += `
                            <div class="meal-item" style="cursor: pointer;" onclick="openEditLogItem('${item.id}')" title="點擊修改份量">
                                <div class="meal-item-icon" style="${iconStyle}">${iconHtml}</div>
                                <div class="meal-item-info">
                                    <div class="meal-item-name">${baseName}</div>
                                    <div class="meal-item-desc" style="display: inline-flex; align-items: center; gap: 5px;">${desc} <i class="fa-solid fa-pen" style="font-size: 9px; opacity: 0.55; color: var(--accent-primary);"></i></div>
                                    <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px; display: flex; gap: 8px; white-space: nowrap;">
                                        <span><span style="color: var(--carb-color); font-weight: bold;">碳</span> ${Math.round(item.carb*10)/10}g</span>
                                        <span><span style="color: var(--pro-color); font-weight: bold;">蛋</span> ${Math.round(item.pro*10)/10}g</span>
                                        <span><span style="color: var(--fat-color); font-weight: bold;">脂</span> ${Math.round(item.fat*10)/10}g</span>
                                    </div>
                                </div>
                                <div class="meal-item-cal" style="display:flex; align-items:center; gap:10px; flex-shrink:0;">
                                    <span>${Math.round(item.cal*10)/10}kcal</span>
                                    <button class="btn-icon" style="color: #ff5555; width:28px; height:28px; font-size:14px; background:var(--bg-main);" onclick="event.stopPropagation(); deleteLogItem(${item.id})">
                                        <i class="fa-solid fa-trash"></i>
                                    </button>
                                </div>
                            </div>
                        `;
                    }
                });
            } else {
                itemsHTML = '';
            }
                
            let suggestStr = '';
            if(meal === 'breakfast' || meal === 'dinner') {
                suggestStr = `建議 ${Math.round(curDayTargets.cals * 0.25)} - ${Math.round(curDayTargets.cals * 0.35)} kcal`;
            } else if(meal === 'lunch') {
                suggestStr = `建議 ${Math.round(curDayTargets.cals * 0.35)} - ${Math.round(curDayTargets.cals * 0.45)} kcal`;
            }
            
            const hasItems = grouped[meal].length > 0;
            const mealMacrosHTML = hasItems
                ? `<div style="font-size:11px; color:var(--text-muted); font-weight:normal; margin-top:2px; display:flex; gap:6px; justify-content:flex-end; white-space:nowrap;">
                    <span><b style="color:var(--carb-color);">碳</b> ${mealCarb}g</span>
                    <span><b style="color:var(--pro-color);">蛋</b> ${mealPro}g</span>
                    <span><b style="color:var(--fat-color);">脂</b> ${mealFat}g</span>
                   </div>`
                : '';

            html += `
                <div class="meal-group-card">
                    <div class="meal-group-header" onclick="openFoodDB('${meal}', '${selectedLogDate}')" style="cursor: pointer; align-items: center; gap: 8px;">
                        <div style="display:flex; align-items:center; gap: 10px; min-width: 0;">
                            <img src="${mealIconMap[meal]}" style="width:40px; height:40px; border-radius:50%; object-fit:cover; flex-shrink:0; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                            <div style="display:flex; flex-direction:${hasItems ? 'column' : 'row'}; align-items:${hasItems ? 'flex-start' : 'baseline'}; gap:${hasItems ? '2px' : '8px'}; min-width:0;">
                                <h3 style="margin:0; white-space:nowrap;">${mealTitleMap[meal]}</h3>
                                ${suggestStr ? `<span class="suggestion" style="margin-left:0; white-space:nowrap; font-size:11px;">${suggestStr}</span>` : ''}
                            </div>
                        </div>
                        <div style="text-align:right; flex-shrink:0; white-space:nowrap;">
                            <div class="total-cal">${Math.round(mealCal * 10) / 10}kcal <i class="fa-solid fa-chevron-right" style="font-size:12px; margin-left:4px;"></i></div>
                            ${mealMacrosHTML}
                        </div>
                    </div>
                    ${itemsHTML}
                </div>
            `;
    });

    container.innerHTML = html;
    renderDateStrip();
}

document.getElementById('btn-clear').addEventListener('click', () => {
    if(confirm('確定要清空當天的飲食紀錄嗎？')) {
        logs = logs.filter(log => (log.date || getTodayDateStr()) !== selectedLogDate);
        setAndSync('fitness_logs', JSON.stringify(logs));
        if (typeof triggerAutoSync === 'function') triggerAutoSync();
        renderLogs();
        updateDashboard();
    }
});

const btnClearWorkout = document.getElementById('btn-clear-workout');
if (btnClearWorkout) {
    btnClearWorkout.addEventListener('click', () => {
        if(confirm('確定要清空今天的運動紀錄嗎？')) {
            if (dailyData[selectedLogDate]) {
                dailyData[selectedLogDate].workouts = [];
                dailyData[selectedLogDate].routineName = '';
                dailyData[selectedLogDate].manualCleared = true;
                setAndSync('fitness_daily', JSON.stringify(dailyData));
                renderWorkout();
                if (typeof updateDashboard === 'function') updateDashboard();
            }
        }
    });
}


// Profile Logic
function setupProfile() {
    const nickname = document.getElementById('nickname');
    const g = document.getElementById('gender');
    const a = document.getElementById('age');
    const h = document.getElementById('height');
    const w = document.getElementById('weight');
    const act = document.getElementById('activity');
    const goal = document.getElementById('goal');
    const customPro = document.getElementById('custom-pro-multiplier');

    function getPreviewTDEE() {
        const gender = g.value || 'male';
        const age = parseInt(a.value) || 25;
        const height = parseInt(h.value) || 170;
        const weight = parseInt(w.value) || 70;
        const activity = parseFloat(act.value) || 1.2;

        let bmr;
        if (gender === 'male') {
            bmr = (10 * weight) + (6.25 * height) - (5 * age) + 5;
        } else {
            bmr = (10 * weight) + (6.25 * height) - (5 * age) - 161;
        }
        return bmr * activity;
    }

    function updateGoalOptions() {
        const tdee = getPreviewTDEE();
        
        let currentGoal = goal.value;
        if (!currentGoal) {
            currentGoal = userProfile.goal || 'maintain';
        }
        if (currentGoal.startsWith('bulk') || currentGoal === 'gain') currentGoal = 'bulk';
        else if (currentGoal.startsWith('cut') || currentGoal === 'lose') currentGoal = 'cut';
        else if (currentGoal.startsWith('recomp')) currentGoal = 'recomp';
        else currentGoal = 'maintain';

        const currentCfg = GOAL_CONFIGS.find(c => c.id === currentGoal) || GOAL_CONFIGS[2];
        
        const goalLabel = document.getElementById('goal-label');
        if (goalLabel) {
            goalLabel.innerHTML = `你的健身目標？`;
        }
        
        const PRO_RANGES = { bulk: '1.6g ~ 2.0g', maintain: '1.6g ~ 1.8g', recomp: '1.8g ~ 2.2g', cut: '2.0g ~ 2.2g' };
        const proRecommendLabel = document.getElementById('pro-recommend-label');
        if (proRecommendLabel) {
            proRecommendLabel.innerHTML = `(建議: ${PRO_RANGES[currentGoal]})`;
        }

        const optionsHTML = GOAL_CONFIGS.map(cfg => {
            const pct = getGoalAdjustmentPercent(cfg.id);
            const pctStr = pct > 0 ? `+${pct}%` : `${pct}%`;
            const diff = Math.round(tdee * (pct / 100));
            const diffStr = diff > 0 ? `+${diff}` : (diff === 0 ? `±0` : `${diff}`);
            const calVal = Math.round(tdee * (1 + pct / 100));
            const isSelected = cfg.id === currentGoal;
            return `
                <div class="goal-option-item" data-val="${cfg.id}" style="padding: 12px 14px; border-bottom: 1px solid var(--card-border); cursor: pointer; background: ${isSelected ? 'rgba(29, 209, 161, 0.08)' : 'transparent'}; transition: background 0.15s ease;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; gap: 8px;">
                        <div style="display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap;">
                            <span style="font-weight: 700; color: var(--text-main); font-size: 14px; white-space: nowrap;">
                                ${cfg.icon} ${cfg.name} 
                            </span>
                            <span style="font-size: 11px; color: var(--accent-primary); font-weight: 600; white-space: nowrap; background: rgba(29, 209, 161, 0.12); padding: 2px 6px; border-radius: 6px;">
                                ${pctStr} (${diffStr} kcal)
                            </span>
                        </div>
                        <span style="font-weight: 700; color: var(--text-main); font-size: 14px; white-space: nowrap;">
                            ${calVal} <span style="font-size: 11px; font-weight: normal; color: var(--text-muted);">kcal</span>
                        </span>
                    </div>
                    <div style="font-size: 12px; color: var(--text-muted); line-height: 1.3;">${cfg.desc}</div>
                </div>
            `;
        }).join('');
        
        const goalOptionsContainer = document.getElementById('goal-options');
        goalOptionsContainer.innerHTML = optionsHTML;

        goal.value = currentGoal;
        const currentPct = getGoalAdjustmentPercent(currentGoal);
        const currentPctStr = currentPct > 0 ? `+${currentPct}%` : `${currentPct}%`;
        const currentDiff = Math.round(tdee * (currentPct / 100));
        const currentDiffStr = currentDiff > 0 ? `+${currentDiff}` : (currentDiff === 0 ? `±0` : `${currentDiff}`);
        const currentCal = Math.round(tdee * (1 + currentPct / 100));
        
        const goalDisplayText = document.getElementById('goal-display-text');
        if (goalDisplayText) {
            goalDisplayText.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; width: 100%; gap: 8px;">
                    <div style="display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap;">
                        <span style="font-weight: 700; color: var(--text-main); font-size: 14px; white-space: nowrap;">${currentCfg.icon} ${currentCfg.name}</span>
                        <span style="color: var(--accent-primary); font-size: 11px; font-weight: 600; white-space: nowrap; background: rgba(29, 209, 161, 0.12); padding: 2px 6px; border-radius: 6px;">${currentPctStr} (${currentDiffStr} kcal)</span>
                    </div>
                    <span style="color: var(--text-main); font-size: 14px; font-weight: 700; white-space: nowrap;">${currentCal} <span style="font-size: 11px; font-weight: normal; color: var(--text-muted);">kcal</span></span>
                </div>
            `;
        }

        // Add click listeners to items
        const optionItems = goalOptionsContainer.querySelectorAll('.goal-option-item');
        optionItems.forEach(item => {
            item.addEventListener('click', (e) => {
                e.stopPropagation();
                goal.value = item.getAttribute('data-val');
                goalOptionsContainer.style.display = 'none';
                updateGoalOptions();
            });
        });
    }


    [g, a, h, w, act].forEach(input => {
        input.addEventListener('input', updateGoalOptions);
        input.addEventListener('change', updateGoalOptions);
    });
    
    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
        const goalOptionsContainer = document.getElementById('goal-options');
        const goalDisplay = document.getElementById('goal-display');
        if (goalOptionsContainer && goalDisplay) {
            if (!goalOptionsContainer.contains(e.target) && !goalDisplay.contains(e.target)) {
                goalOptionsContainer.style.display = 'none';
            }
        }
    });

    if (nickname) nickname.value = userProfile.nickname || '';
    g.value = userProfile.gender || 'male';
    a.value = userProfile.age || '';
    h.value = userProfile.height || '';
    w.value = userProfile.weight || '';
    act.value = userProfile.activity || '1.2';
    
    if (customPro) {
        customPro.value = userProfile.customProMultiplier || '';
        customPro.addEventListener('input', updateGoalOptions);
    }
    
    function updateBMI() {
        const height = parseFloat(h.value);
        const weight = parseFloat(w.value);
        if (height > 0 && weight > 0) {
            const hM = height / 100;
            const bmi = weight / (hM * hM);
            const bmiEl = document.getElementById('inline-bmi-val');
            if (bmiEl) {
                bmiEl.innerText = bmi.toFixed(1);
                const disp = document.getElementById('inline-bmi-display');
                if (disp) disp.style.display = 'flex';
            }
        } else {
            const disp = document.getElementById('inline-bmi-display');
            if (disp) disp.style.display = 'none';
        }
    }

    [h, w].forEach(input => {
        input.addEventListener('input', updateBMI);
        input.addEventListener('change', updateBMI);
    });

    updateBMI();
    updateGoalOptions();

    document.getElementById('btn-save-profile').addEventListener('click', () => {
        let rawGoal = goal.value || 'maintain';
        if (rawGoal.startsWith('bulk') || rawGoal === 'gain') rawGoal = 'bulk';
        else if (rawGoal.startsWith('cut') || rawGoal === 'lose') rawGoal = 'cut';
        else if (rawGoal.startsWith('recomp')) rawGoal = 'recomp';
        else rawGoal = 'maintain';

        userProfile = {
            ...userProfile,
            nickname: nickname ? nickname.value : '',
            gender: g.value,
            age: parseInt(a.value),
            height: parseInt(h.value),
            weight: parseInt(w.value),
            activity: parseFloat(act.value),
            goal: rawGoal,
            pace: 'standard',
            customProMultiplier: customPro && customPro.value ? parseFloat(customPro.value) : null
        };
        setAndSync('fitness_profile', JSON.stringify(userProfile));
        calculateTargets();
        updateDashboard();
        alert('儲存成功！已重新計算目標熱量。');
    });
}

// ========================
// Goal Adjustments Modal
// ========================
function openGoalAdjustModal() {
    const modal = document.getElementById('goal-adjust-modal');
    if (!modal) return;
    renderGoalAdjustInputs();
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
}

function closeGoalAdjustModal() {
    const modal = document.getElementById('goal-adjust-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
}

function renderGoalAdjustInputs() {
    const list = document.getElementById('goal-adjust-list');
    if (!list) return;

    let tdee = (typeof calcTDEE === 'function' ? calcTDEE() : 0);
    if (!tdee) {
        const wVal = parseFloat(document.getElementById('weight')?.value) || 70;
        const hVal = parseFloat(document.getElementById('height')?.value) || 170;
        const aVal = parseFloat(document.getElementById('age')?.value) || 25;
        const gVal = document.getElementById('gender')?.value || 'male';
        const actVal = parseFloat(document.getElementById('activity')?.value) || 1.2;
        const constant = gVal === 'male' ? 5 : -161;
        const bmr = (10 * wVal) + (6.25 * hVal) - (5 * aVal) + constant;
        tdee = bmr * actVal;
    }
    tdee = tdee || 2000;

    const currentAdjs = getGoalAdjustments();

    list.innerHTML = GOAL_CONFIGS.map(cfg => {
        const val = currentAdjs[cfg.id];
        const cal = Math.round(tdee * (1 + val / 100));
        const diff = Math.round(tdee * (val / 100));
        const diffStr = diff > 0 ? `+${diff}` : (diff === 0 ? `±0` : `${diff}`);
        return `
            <div style="background: var(--bg-main); border: 1px solid var(--card-border); border-radius: 12px; padding: 12px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                    <div>
                        <span style="font-weight: 600; font-size: 14px; color: var(--text-main);">${cfg.icon} ${cfg.name}</span>
                        <span style="font-size: 11px; color: var(--text-muted); margin-left: 6px;">${cfg.desc}</span>
                    </div>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                    <div style="display: flex; align-items: center; gap: 4px;">
                        <span style="font-size: 12px; color: var(--text-muted);">微調幅度:</span>
                        <input type="number" id="goal-adj-${cfg.id}" class="input-field goal-adj-input" 
                            data-goal="${cfg.id}" value="${val}" step="0.5" 
                            style="width: 70px; height: 32px; padding: 0 6px; text-align: center; font-size: 13px; font-weight: bold; border-radius: 6px; margin: 0; min-height: 32px;"
                            oninput="updateGoalAdjustPreview('${cfg.id}', ${tdee})">
                        <span style="font-size: 13px; font-weight: bold; color: var(--text-muted);">%</span>
                    </div>
                    <div id="goal-adj-preview-${cfg.id}" style="font-size: 12px; text-align: right; color: var(--accent-primary); font-weight: 600;">
                        ${cal} kcal <span style="font-size: 11px; font-weight: normal; color: var(--text-muted);">(${diffStr} kcal)</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function updateGoalAdjustPreview(goalId, tdee) {
    const input = document.getElementById(`goal-adj-${goalId}`);
    const preview = document.getElementById(`goal-adj-preview-${goalId}`);
    if (!input || !preview) return;
    const val = parseFloat(input.value) || 0;
    const cal = Math.round(tdee * (1 + val / 100));
    const diff = Math.round(tdee * (val / 100));
    const diffStr = diff > 0 ? `+${diff}` : (diff === 0 ? `±0` : `${diff}`);
    preview.innerHTML = `${cal} kcal <span style="font-size: 11px; font-weight: normal; color: var(--text-muted);">(${diffStr} kcal)</span>`;
}

function resetGoalAdjustments() {
    GOAL_CONFIGS.forEach(cfg => {
        const input = document.getElementById(`goal-adj-${cfg.id}`);
        if (input) {
            input.value = cfg.defaultPercent;
        }
    });
    let tdee = (typeof calcTDEE === 'function' ? calcTDEE() : 0);
    if (!tdee) {
        const wVal = parseFloat(document.getElementById('weight')?.value) || 70;
        const hVal = parseFloat(document.getElementById('height')?.value) || 170;
        const aVal = parseFloat(document.getElementById('age')?.value) || 25;
        const gVal = document.getElementById('gender')?.value || 'male';
        const actVal = parseFloat(document.getElementById('activity')?.value) || 1.2;
        const constant = gVal === 'male' ? 5 : -161;
        const bmr = (10 * wVal) + (6.25 * hVal) - (5 * aVal) + constant;
        tdee = bmr * actVal;
    }
    tdee = tdee || 2000;
    GOAL_CONFIGS.forEach(cfg => {
        updateGoalAdjustPreview(cfg.id, tdee);
    });
}

function saveGoalAdjustments() {
    const newAdjustments = {};
    GOAL_CONFIGS.forEach(cfg => {
        const input = document.getElementById(`goal-adj-${cfg.id}`);
        const parsed = input ? parseFloat(input.value) : cfg.defaultPercent;
        newAdjustments[cfg.id] = isNaN(parsed) ? cfg.defaultPercent : parsed;
    });

    userProfile = {
        ...userProfile,
        goalAdjustments: newAdjustments
    };

    setAndSync('fitness_profile', JSON.stringify(userProfile));
    
    // 重新計算目標與儀表板
    calculateTargets();
    const goalDisplay = document.getElementById('goal-display');
    if (goalDisplay && typeof updateGoalOptions === 'function') {
        updateGoalOptions();
    }
    if (typeof updateDashboard === 'function') updateDashboard();
    
    closeGoalAdjustModal();
    alert('目標數值調整成功！已即時更新每日熱量。');
}

window.openGoalAdjustModal = openGoalAdjustModal;
window.closeGoalAdjustModal = closeGoalAdjustModal;
window.resetGoalAdjustments = resetGoalAdjustments;
window.saveGoalAdjustments = saveGoalAdjustments;
window.updateGoalAdjustPreview = updateGoalAdjustPreview;

// Scanner (Kept intact)


// Global scope
window.openFoodDB = openFoodDB;
window.closeFoodDB = closeFoodDB;
window.selectFood = selectFood;
window.closeFoodSetup = closeFoodSetup;
window.openScanner = openScanner;
window.closeScanner = closeScanner;
window.callGeminiVisionAPI = callGeminiVisionAPI;
window.saveGeminiKey = saveGeminiKey;
window.toggleScanItem = toggleScanItem;
window.confirmScanResults = confirmScanResults;
window.resetScanner = resetScanner;
window.switchCategory = switchCategory;
window.toggleFavorite = toggleFavorite;

// Custom Food Logic
function openCustomFood() {
    const modal = document.getElementById('custom-food-modal');
    if (modal) modal.style.display = 'flex';

    const catSelect = document.getElementById('cf-category');
    if (catSelect) {
        const defaultCat = (activeCategory && activeCategory !== 'favorites') ? activeCategory : 'custom';
        catSelect.innerHTML = getAssignableCategories().map(c => 
            `<option value="${c.id}" ${c.id === defaultCat ? 'selected' : ''}>${c.name}</option>`
        ).join('');
    }
}

function closeCustomFood() {
    document.getElementById('custom-food-modal').style.display = 'none';
}

function saveCustomFood() {
    const rawName = document.getElementById('cf-name').value.trim();
    const rawCal = parseFloat(document.getElementById('cf-cal').value);
    const rawWeight = parseFloat(document.getElementById('cf-weight')?.value);
    const cals = Math.round(rawCal * 10) / 10;
    const p = Math.round((parseFloat(document.getElementById('cf-pro').value) || 0) * 10) / 10;
    const c = Math.round((parseFloat(document.getElementById('cf-carb').value) || 0) * 10) / 10;
    const f = Math.round((parseFloat(document.getElementById('cf-fat').value) || 0) * 10) / 10;
    const chosenCategory = document.getElementById('cf-category')?.value || 'custom';

    if (!rawName) {
        alert("請填寫食物名稱！");
        return;
    }
    if (isNaN(cals) || cals < 0) {
        alert("請填寫正確的熱量數值！");
        return;
    }

    const weightPerServing = (!isNaN(rawWeight) && rawWeight > 0) ? Math.round(rawWeight * 10) / 10 : null;
    const hasSpecInName = /\([^)]+\)/.test(rawName);
    const name = (weightPerServing && !hasSpecInName) ? `${rawName} (${weightPerServing}g)` : rawName;

    const catObj = foodDatabase.categories.find(cat => cat.id === chosenCategory);

    const newFood = {
        id: 'cf_' + Date.now(),
        categoryId: chosenCategory,
        name: name,
        cals: cals,
        macros: { p, c, f },
        ...(weightPerServing ? { weightPerServing } : {}),
        icon: catObj ? catObj.icon : 'fluent-emoji-flat:memo'
    };

    // Save to local custom foods
    customFoods.push(newFood);
    setAndSync('customFoods', JSON.stringify(customFoods));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
    
    // Inject into runtime database at the top
    foodDatabase.foods.unshift(newFood);
    
    // Reset form
    document.getElementById('cf-name').value = '';
    document.getElementById('cf-cal').value = '';
    const weightEl = document.getElementById('cf-weight');
    if (weightEl) weightEl.value = '';
    document.getElementById('cf-pro').value = '';
    document.getElementById('cf-carb').value = '';
    document.getElementById('cf-fat').value = '';
    
    closeCustomFood();
    
    // Switch to chosen category to see it immediately
    switchCategory(chosenCategory);
}

window.openCustomFood = openCustomFood;
window.closeCustomFood = closeCustomFood;
window.saveCustomFood = saveCustomFood;
window.commitCart = commitCart;
window.selectLogDate = selectLogDate;
window.showInfo = showInfo;
window.closeInfoModal = closeInfoModal;
window.copyYesterdayMeal = copyYesterdayMeal;
window.changeAddingMeal = changeAddingMeal;
window.openCartModal = openCartModal;
window.closeCartModal = closeCartModal;
window.removeCartItem = removeCartItem;

window.toggleSubItems = function(id) {
    const el = document.getElementById(`subitems-${id}`);
    const chev = document.getElementById(`chevron-${id}`);
    if (el) {
        if (el.style.display === 'none') {
            el.style.display = 'block';
            if (chev) chev.style.transform = 'rotate(180deg)';
        } else {
            el.style.display = 'none';
            if (chev) chev.style.transform = 'rotate(0deg)';
        }
    }
};

window.deleteLogItem = function(id) {
    if (!confirm("確定要刪除這筆紀錄嗎？")) return;
    logs = logs.filter(log => log.id !== id);
    setAndSync('fitness_logs', JSON.stringify(logs));
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
    updateDashboard();
    renderLogs();
};

window.updateLogWeight = function(delta) {
    if (!dailyData[selectedLogDate]) {
        dailyData[selectedLogDate] = { water: 0, weight: userProfile.weight || 70 };
    }
    
    let currentWeight = parseFloat(dailyData[selectedLogDate].weight || userProfile.weight || 70);
    currentWeight = Math.round((currentWeight + delta) * 10) / 10;
    
    dailyData[selectedLogDate].weight = currentWeight;
    setAndSync('fitness_daily', JSON.stringify(dailyData));
    
    
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
    renderLogs();
};

window.updateLogWater = function(delta) {
    if (!dailyData[selectedLogDate]) {
        dailyData[selectedLogDate] = { water: 0, weight: userProfile.weight || 70 };
    }
    
    let currentWater = parseInt(dailyData[selectedLogDate].water || 0);
    currentWater = Math.max(0, currentWater + delta);
    
    dailyData[selectedLogDate].water = currentWater;
    setAndSync('fitness_daily', JSON.stringify(dailyData));
    
    if (selectedLogDate === getTodayDateStr()) {
        document.getElementById('water-val').innerText = currentWater;
    }
    
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
    renderLogs();
};

let overviewOffsetWeeks = 0;
let overviewWeightChartInstance = null;
let overviewCalorieChartInstance = null;
let overviewBurnedChartInstance = null;

function overviewChangeWeek(delta) {
    overviewOffsetWeeks += delta;
    if (overviewOffsetWeeks > 0) overviewOffsetWeeks = 0;
    renderOverview();
}

window.overviewChangeWeek = overviewChangeWeek;

function renderOverview() {
    const today = new Date();
    const currentDay = today.getDay(); // 0 is Sunday, 1 is Monday
    const distanceToMonday = currentDay === 0 ? 6 : currentDay - 1;
    
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - distanceToMonday + (overviewOffsetWeeks * 7));
    
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    
    const formatRange = (d) => `${d.getMonth()+1}月${d.getDate()}日`;
    const rangeText = `${formatRange(startOfWeek)} - ${formatRange(endOfWeek)}`;
    document.getElementById('overview-weight-date-range').innerText = rangeText;
    document.getElementById('overview-cal-date-range').innerText = rangeText;
    
    const burnedRangeEl = document.getElementById('overview-burned-date-range');
    if (burnedRangeEl) burnedRangeEl.innerText = rangeText;

    const muscleRangeEl = document.getElementById('overview-muscle-date-range');
    if (muscleRangeEl) muscleRangeEl.innerText = rangeText;

    const summaryRangeEl = document.getElementById('overview-summary-date-range');
    if (summaryRangeEl) summaryRangeEl.innerText = rangeText;
    
    const labels = ['一', '二', '三', '四', '五', '六', '日'];
    const subLabels = [];
    const weightData = [];
    const calorieData = [];
    const burnedData = [];
    const burnedTimeData = [];
    
    let sumCal = 0;
    let daysWithCal = 0;
    let sumBurned = 0;
    let sumBurnedTime = 0;
    let daysWithBurned = 0;
    let lastValidWeight = userProfile.weight || 70;
    
    for (let i = 1; i <= 30; i++) {
        let prevD = new Date(startOfWeek);
        prevD.setDate(startOfWeek.getDate() - i);
        let dStr = prevD.toLocaleDateString('en-CA');
        if (dailyData[dStr] && dailyData[dStr].weight) {
            lastValidWeight = dailyData[dStr].weight;
            break;
        }
    }

    for (let i = 0; i < 7; i++) {
        let d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        let dStr = d.toLocaleDateString('en-CA');
        subLabels.push(`${d.getMonth()+1}/${d.getDate()}`);
        
        if (dailyData[dStr] && dailyData[dStr].weight) {
            lastValidWeight = dailyData[dStr].weight;
        }
        
        const isFuture = new Date(dStr) > new Date(getTodayDateStr());
        if (isFuture) {
            weightData.push(null);
            calorieData.push(null);
            burnedData.push(null);
        } else {
            weightData.push(lastValidWeight);
            
            let dayCals = 0;
            const dayLogs = logs.filter(log => (log.date || getTodayDateStr()) === dStr);
            dayLogs.forEach(log => { dayCals += log.cal; });
            calorieData.push(dayCals);
            if(dayCals > 0) {
                sumCal += dayCals;
                daysWithCal++;
            }
            
            let dayBurned = (dailyData[dStr] && dailyData[dStr].burned) ? dailyData[dStr].burned : 0;
            let dayBurnedTime = (dailyData[dStr] && dailyData[dStr].burnedTime) ? dailyData[dStr].burnedTime : 0;
            burnedData.push(dayBurned);
            burnedTimeData.push(dayBurnedTime);
            if(dayBurned > 0 || dayBurnedTime > 0) {
                sumBurned += dayBurned;
                sumBurnedTime += dayBurnedTime;
                daysWithBurned++;
            }
        }
    }
    
    document.getElementById('overview-current-weight').innerText = `${lastValidWeight} kg`;
    const avgCal = daysWithCal > 0 ? Math.round(sumCal / daysWithCal) : 0;
    document.getElementById('overview-avg-cal').innerText = `${avgCal} kcal`;

    // Build weekly nutrition summary data
    const weeklyNutrition = [];
    const dayLabelsShort = ['一', '二', '三', '四', '五', '六', '日'];
    for (let i = 0; i < 7; i++) {
        let d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        let dStr = d.toLocaleDateString('en-CA');
        const isFuture = new Date(dStr) > new Date(getTodayDateStr());
        const dayLogs = logs.filter(log => (log.date || getTodayDateStr()) === dStr);
        let dayCals = 0, dayPro = 0, dayCarb = 0, dayFat = 0;
        dayLogs.forEach(log => {
            dayCals += log.cal  || 0;
            dayPro  += log.pro  || 0;
            dayCarb += log.carb || 0;
            dayFat  += log.fat  || 0;
        });
        weeklyNutrition.push({
            label: dayLabelsShort[i],
            date: `${d.getMonth()+1}/${d.getDate()}`,
            fullDate: dStr,
            isFuture,
            hasData: dayCals > 0,
            cals: Math.round(dayCals * 10) / 10, pro: Math.round(dayPro * 10) / 10,
            carb: Math.round(dayCarb * 10) / 10, fat: Math.round(dayFat * 10) / 10
        });
    }
    
    const avgBurned = daysWithBurned > 0 ? Math.round(sumBurned / daysWithBurned) : 0;
    const avgBurnedTime = daysWithBurned > 0 ? Math.round(sumBurnedTime / daysWithBurned) : 0;
    const elAvgBurned = document.getElementById('overview-avg-burned');
    if (elAvgBurned) {
        if (avgBurnedTime > 0) {
            elAvgBurned.innerText = `${avgBurned} kcal, ${avgBurnedTime} 分鐘`;
        } else {
            elAvgBurned.innerText = `${avgBurned} kcal`;
        }
    }
    
    const isDark = document.body.getAttribute('data-theme') === 'dark';
    const cMain = isDark ? 'rgba(255, 255, 255, 0.7)' : 'rgba(0, 0, 0, 0.7)';
    const cTick = isDark ? 'rgba(255, 255, 255, 0.5)' : 'rgba(0, 0, 0, 0.5)';
    const cSub = isDark ? 'rgba(255, 255, 255, 0.4)' : 'rgba(0, 0, 0, 0.4)';
    const cGrid = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)';
    
    const commonOptions = {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
            padding: { bottom: 25 }
        },
        plugins: { 
            legend: { display: false },
            tooltip: {
                callbacks: {
                    title: function(context) {
                        const idx = context[0].dataIndex;
                        return `星期${labels[idx]} (${subLabels[idx]})`;
                    }
                }
            }
        },
        scales: {
            x: {
                grid: { display: false, drawBorder: false },
                ticks: { color: cMain, font: { size: 14 } }
            }
        }
    };

    Chart.defaults.color = cMain;
    Chart.defaults.font.family = 'Inter, sans-serif';

    const wCtx = document.getElementById('overviewWeightChart');
    if(wCtx) {
        if (overviewWeightChartInstance) overviewWeightChartInstance.destroy();
        overviewWeightChartInstance = new Chart(wCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    data: weightData,
                    borderColor: '#ff79c6',
                    backgroundColor: '#ff79c6',
                    borderWidth: 3,
                    tension: 0.1,
                    pointBackgroundColor: isDark ? '#fff' : '#fff',
                    pointBorderColor: '#ff79c6',
                    pointBorderWidth: 2,
                    pointRadius: 6,
                    pointHoverRadius: 8
                }]
            },
            options: {
                ...commonOptions,
                scales: {
                    x: commonOptions.scales.x,
                    y: {
                        grid: { display: false, drawBorder: false },
                        ticks: { color: cTick, stepSize: 1, padding: 10 }
                    }
                }
            },
            plugins: [{
                id: 'customSubLabels',
                afterDraw: (chart) => {
                    const ctx = chart.ctx;
                    ctx.save();
                    ctx.textAlign = 'center';
                    ctx.fillStyle = cSub;
                    ctx.font = '10px sans-serif';
                    const xAxis = chart.scales.x;
                    const yPos = xAxis.bottom + 15;
                    xAxis.ticks.forEach((tick, i) => {
                        if(subLabels[i]) ctx.fillText(subLabels[i], xAxis.getPixelForTick(i), yPos);
                    });
                    ctx.restore();
                }
            }]
        });
    }

    const cCtx = document.getElementById('overviewCalorieChart');
    if(cCtx) {
        if (overviewCalorieChartInstance) overviewCalorieChartInstance.destroy();
        overviewCalorieChartInstance = new Chart(cCtx.getContext('2d'), {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    data: calorieData.map(v => v === null ? 0 : v),
                    backgroundColor: calorieData.map(val => val > 0 ? '#ffb86c' : cGrid),
                    borderRadius: 8,
                    barThickness: 24
                }]
            },
            options: {
                ...commonOptions,
                scales: {
                    x: commonOptions.scales.x,
                    y: {
                        grid: { color: cGrid, drawBorder: false, borderDash: [5, 5] },
                        ticks: { color: cTick, maxTicksLimit: 5, padding: 10 },
                        suggestedMax: TARGET_CALS + 200
                    }
                }
            },
            plugins: [{
                id: 'customSubLabelsCal',
                afterDraw: (chart) => {
                    const ctx = chart.ctx;
                    ctx.save();
                    ctx.textAlign = 'center';
                    ctx.fillStyle = cSub;
                    ctx.font = '10px sans-serif';
                    const xAxis = chart.scales.x;
                    const yPos = xAxis.bottom + 15;
                    xAxis.ticks.forEach((tick, i) => {
                        if(subLabels[i]) ctx.fillText(subLabels[i], xAxis.getPixelForTick(i), yPos);
                    });
                    ctx.restore();
                }
            }]
        });
    }

    const bCtx = document.getElementById('overviewBurnedChart');
    if(bCtx) {
        if (overviewBurnedChartInstance) overviewBurnedChartInstance.destroy();
        overviewBurnedChartInstance = new Chart(bCtx.getContext('2d'), {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    data: burnedData.map(v => v === null ? 0 : v),
                    backgroundColor: burnedData.map(val => val > 0 ? '#ff9ff3' : cGrid),
                    borderRadius: 8,
                    barThickness: 24
                }]
            },
            options: {
                ...commonOptions,
                plugins: {
                    ...commonOptions.plugins,
                    tooltip: {
                        ...commonOptions.plugins.tooltip,
                        callbacks: {
                            ...commonOptions.plugins.tooltip.callbacks,
                            label: function(context) {
                                const val = context.raw;
                                const time = burnedTimeData[context.dataIndex];
                                if (time > 0) {
                                    return `${val} kcal (${time} 分鐘)`;
                                }
                                return `${val} kcal`;
                            }
                        }
                    }
                },
                scales: {
                    x: commonOptions.scales.x,
                    y: {
                        grid: { color: cGrid, drawBorder: false, borderDash: [5, 5] },
                        ticks: { color: cTick, maxTicksLimit: 5, padding: 10 },
                        suggestedMax: 500
                    }
                }
            },
            plugins: [{
                id: 'customSubLabelsBurned',
                afterDraw: (chart) => {
                    const ctx = chart.ctx;
                    ctx.save();
                    ctx.textAlign = 'center';
                    ctx.fillStyle = cSub;
                    ctx.font = '10px sans-serif';
                    const xAxis = chart.scales.x;
                    const yPos = xAxis.bottom + 15;
                    xAxis.ticks.forEach((tick, i) => {
                        if(subLabels[i]) ctx.fillText(subLabels[i], xAxis.getPixelForTick(i), yPos);
                    });
                    ctx.restore();
                }
            }]
        });
    }

    // ── 週達標摘要卡片 ──
    const summaryEl = document.getElementById('overview-weekly-summary');
    if (summaryEl) {
        let rows = '';
        weeklyNutrition.forEach(day => {
            if (day.isFuture) {
                rows += `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;opacity:0.3;">
                    <span style="width:28px;font-size:12px;font-weight:600;color:var(--text-muted);">${day.label}</span>
                    <span style="font-size:11px;color:var(--text-muted);flex:1;">${day.date}</span>
                </div>`;
                return;
            }
            if (!day.hasData) {
                rows += `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;">
                    <span style="width:28px;font-size:12px;font-weight:600;color:var(--text-muted);">${day.label}</span>
                    <span style="font-size:11px;color:var(--text-muted);flex:1;">${day.date}</span>
                    <span style="font-size:11px;color:var(--text-muted);">無紀錄</span>
                </div>`;
                return;
            }
            const dayTar = getDayTargets(day.fullDate || getTodayDateStr());
            const calPct = Math.min(day.cals / dayTar.cals, 1.2);
            const proPct = Math.min(day.pro / dayTar.pro, 1.2);
            const carbPct = Math.min(day.carb / dayTar.carb, 1.2);
            const fatPct = Math.min(day.fat / dayTar.fat, 1.2);

            const getStatusColor = (val, target) => {
                if (!target || target <= 0) return '#E5E7EB';
                const ratio = val / target;
                if (ratio >= 0.95 && ratio <= 1.05) return '#1dd1a1';
                if (ratio > 1.15) return '#d63031';
                if (ratio > 1.05) return '#ff7675';
                if (ratio < 0.85) return '#f39c12';
                return '#f6e58d';
            };

            const calColor = getStatusColor(day.cals, dayTar.cals);
            const carbColor = getStatusColor(day.carb, dayTar.carb);
            const proColor = getStatusColor(day.pro, dayTar.pro);
            const fatColor = getStatusColor(day.fat, dayTar.fat);

            const bar = (pct, color) => `<div style="flex:1;height:5px;background:rgba(128,128,128,0.15);border-radius:4px;overflow:hidden;">
                <div style="height:100%;width:${Math.min(Math.round(pct*100), 100)}%;background:${color};border-radius:4px;transition:width .3s;"></div>
            </div>`;
            const restBadge = dayTar.isRest ? '<span style="font-size:9px;background:rgba(255,159,67,0.18);color:#ff9f43;padding:1px 5px;border-radius:4px;font-weight:600;margin-left:4px;">休</span>' : '';
            rows += `<div style="padding:8px 0;border-bottom:1px solid var(--card-border);">
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;">
                    <span style="width:28px;font-size:12px;font-weight:700;">${day.label}</span>
                    <span style="font-size:11px;color:var(--text-muted);">${day.date}${restBadge}</span>
                    <span style="margin-left:auto;font-size:12px;font-weight:600;color:${calColor};">${day.cals} kcal</span>
                    <span style="font-size:10px;color:#6B7280;">/ ${dayTar.cals}</span>
                </div>
                <div style="display:flex;flex-direction:column;gap:3px;">
                    <div style="display:flex;align-items:center;gap:6px;">
                        <span style="font-size:10px;color:var(--text-muted);width:14px;">碳</span>
                        ${bar(carbPct, 'var(--carb-color)')}
                        <span style="font-size:10px;min-width:76px;text-align:right;white-space:nowrap;">
                            <strong style="color:${carbColor};">${day.carb}g</strong><span style="font-size:9px;color:#6B7280;"> / ${dayTar.carb}g</span>
                        </span>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;">
                        <span style="font-size:10px;color:var(--text-muted);width:14px;">蛋</span>
                        ${bar(proPct, 'var(--pro-color)')}
                        <span style="font-size:10px;min-width:76px;text-align:right;white-space:nowrap;">
                            <strong style="color:${proColor};">${day.pro}g</strong><span style="font-size:9px;color:#6B7280;"> / ${dayTar.pro}g</span>
                        </span>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;">
                        <span style="font-size:10px;color:var(--text-muted);width:14px;">脂</span>
                        ${bar(fatPct, 'var(--fat-color)')}
                        <span style="font-size:10px;min-width:76px;text-align:right;white-space:nowrap;">
                            <strong style="color:${fatColor};">${day.fat}g</strong><span style="font-size:9px;color:#6B7280;"> / ${dayTar.fat}g</span>
                        </span>
                    </div>
                </div>
            </div>`;
        });
        summaryEl.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <h3 style="font-size:16px;margin:0;">週達標摘要 <i class="fa-solid fa-circle-info" onclick="showInfo('status')" style="cursor:pointer; color:var(--text-muted); font-size:14px; margin-left: 4px;"></i></h3>
                <div style="display:flex;gap:8px;font-size:10px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
                      <span style="color:#f39c12;">■ 嚴重不足</span>
                      <span style="color:#f6e58d;">■ 不足</span>
                      <span style="color:#1dd1a1;">■ 達標</span>
                      <span style="color:#ff7675;">■ 超標</span>
                      <span style="color:#d63031;">■ 嚴重超標</span>
                  </div>
            </div>
            ${rows}
        `;
    }

    renderWeeklyMuscleSets(startOfWeek);
}

function renderWeeklyMuscleSets(startOfWeek) {
    const container = document.getElementById('overview-muscle-sets-content');
    const totalEl = document.getElementById('overview-total-sets');
    if (!container) return;

    // 肌群每週建議基準（用於進度條比例參考：大肌群 12 組、小肌群/輔助 8 組）
    const MUSCLE_META = {
        '胸部':       { target: 12, color: '#ff6b6b', group: 'major' },
        '背部':       { target: 12, color: '#38bdf8', group: 'major' },
        '臀腿':       { target: 12, color: '#f59e0b', group: 'major' },
        '肩部':       { target: 10, color: '#a78bfa', group: 'minor' },
        '肱二頭肌':   { target: 8,  color: '#1dd1a1', group: 'minor' },
        '肱三頭肌':   { target: 8,  color: '#fb923c', group: 'minor' },
        '腰腹':       { target: 8,  color: '#facc15', group: 'aux' },
        '徒手與核心': { target: 8,  color: '#2dd4bf', group: 'aux' },
        '肩袖':       { target: 6,  color: '#818cf8', group: 'aux' },
        '前臂':       { target: 6,  color: '#f472b6', group: 'aux' },
        '小腿':       { target: 6,  color: '#60a5fa', group: 'aux' },
        '居家有氧':   { target: 8,  color: '#fb7185', group: 'cardio' },
        '其他':       { target: 8,  color: '#94a3b8', group: 'aux' }
    };

    const muscleMap = {}; // { cat: { sets: number, exercises: { name: sets } } }
    let totalSets = 0;

    for (let i = 0; i < 7; i++) {
        const d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        const dStr = d.toLocaleDateString('en-CA');
        const entry = dailyData[dStr];
        if (!entry || !Array.isArray(entry.workouts)) continue;

        entry.workouts.forEach(ex => {
            if (!isWorkoutCompleted(ex)) return;
            if (ex.type === 'cardio') return;
            const sets = parseInt(ex.sets) || 0;
            if (sets <= 0) return;

            const cat = (typeof getExerciseCategory === 'function' ? getExerciseCategory(ex.name) : '') || '其他';
            if (cat === '器材有氧') return;

            if (!muscleMap[cat]) muscleMap[cat] = { sets: 0, exercises: {} };
            muscleMap[cat].sets += sets;
            muscleMap[cat].exercises[ex.name] = (muscleMap[cat].exercises[ex.name] || 0) + sets;
            totalSets += sets;
        });
    }

    if (totalEl) totalEl.innerText = `${totalSets} 組`;

    const sorted = Object.entries(muscleMap).sort((a, b) => b[1].sets - a[1].sets);

    if (sorted.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 24px 12px; color: var(--text-muted); font-size: 13px;">
                本週尚未完成任何重訓 / 核心組數紀錄
            </div>
        `;
        return;
    }

    const majorMuscles = ['胸部', '背部', '臀腿', '肩部', '肱二頭肌', '肱三頭肌'];
    const untrainedMajors = majorMuscles.filter(m => !muscleMap[m]);

    const rowsHtml = sorted.map(([cat, data]) => {
        const meta = MUSCLE_META[cat] || MUSCLE_META['其他'];
        const pct = Math.min(100, Math.round((data.sets / meta.target) * 100));
        const reached = data.sets >= meta.target;
        const exSummary = Object.entries(data.exercises)
            .sort((a, b) => b[1] - a[1])
            .map(([n, s]) => `${n} ${s}組`)
            .join('、');

        return `
            <div style="padding: 10px 0; border-top: 1px solid var(--card-border);">
                <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; gap: 8px;">
                    <span style="font-size: 14px; font-weight: 600; color: var(--text-main);">${cat}</span>
                    <span style="font-size: 13px; font-weight: 700; color: ${reached ? 'var(--accent-primary)' : 'var(--text-main)'}; white-space: nowrap;">
                        ${data.sets} 組 <span style="font-size: 11px; font-weight: normal; color: var(--text-muted);">/ 建議 ${meta.target} 組</span>
                    </span>
                </div>
                <div style="height: 8px; background: var(--bg-main); border-radius: 4px; overflow: hidden; margin-bottom: 6px;">
                    <div style="height: 100%; width: ${pct}%; background: ${reached ? 'var(--accent-primary)' : meta.color}; border-radius: 4px; transition: width 0.35s ease;"></div>
                </div>
                <div style="font-size: 12px; color: var(--text-muted); line-height: 1.4;">${exSummary}</div>
            </div>
        `;
    }).join('');

    const untrainedHtml = untrainedMajors.length > 0
        ? `<div style="margin-top: 10px; padding: 10px 12px; background: var(--bg-main); border-radius: 10px; font-size: 12px; color: var(--text-muted); line-height: 1.5;">
               <strong style="color: var(--text-main);">本週尚未訓練：</strong>${untrainedMajors.join('、')}
           </div>`
        : `<div style="margin-top: 10px; padding: 10px 12px; background: rgba(29, 209, 161, 0.1); border-radius: 10px; font-size: 12px; color: var(--accent-primary); font-weight: 600;">
               本週六大主要肌群皆已訓練到！
           </div>`;

    container.innerHTML = `${rowsHtml}${untrainedHtml}`;
}

window.switchOverviewTab = function(tabId, btnEl) {
    ['charts', 'muscles', 'summary'].forEach(id => {
        const panel = document.getElementById(`overview-tab-${id}`);
        if (panel) panel.style.display = (id === tabId) ? 'block' : 'none';
    });
    const bar = document.getElementById('overview-jump-bar');
    if (bar) {
        bar.querySelectorAll('.overview-jump-btn').forEach(b => {
            b.classList.toggle('active', btnEl ? b === btnEl : b.getAttribute('data-tab') === tabId);
        });
    }
    if (tabId === 'charts') {
        requestAnimationFrame(() => {
            if (overviewWeightChartInstance) overviewWeightChartInstance.resize();
            if (overviewCalorieChartInstance) overviewCalorieChartInstance.resize();
            if (overviewBurnedChartInstance) overviewBurnedChartInstance.resize();
        });
    }
};

window.renderOverview = renderOverview;

// Keyframes
const style = document.createElement('style');
style.innerHTML = `@keyframes scan { 0% { top: 0; } 50% { top: 100%; } 100% { top: 0; } }`;
document.head.appendChild(style);
// Init called at the end of the file
// Calendar Modal Logic
let calendarBaseDate = new Date();

function openCalendarModal() {
    document.getElementById('calendar-modal').classList.remove('hidden');
    renderCalendar();
}

function closeCalendarModal() {
    document.getElementById('calendar-modal').classList.add('hidden');
}

function changeCalendarMonth(delta) {
    calendarBaseDate.setMonth(calendarBaseDate.getMonth() + delta);
    renderCalendar();
}

function renderCalendar() {
    try {
        const year = calendarBaseDate.getFullYear();
        const month = calendarBaseDate.getMonth();
        
        const titleEl = document.getElementById('calendar-month-title');
        if (titleEl) {
            titleEl.innerText = year + '年 ' + String(month + 1).padStart(2, '0') + '月';
        }
        
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        
        const grid = document.getElementById('calendar-grid');
        if (!grid) return;
        
        let html = '';
        
        for (let i = 0; i < firstDay; i++) {
            html += '<div></div>';
        }
        
        const isWorkoutView = document.getElementById('view-workout').classList.contains('active');
        
        for (let day = 1; day <= daysInMonth; day++) {
            const dStr = year + '-' + String(month+1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
            
            let isSelected = (dStr === selectedLogDate);
            let isToday = (dStr === getTodayDateStr());
            
            let dotColor = null;
            if (isWorkoutView) {
                const wStatus = getWorkoutDayStatus(dStr);
                dotColor = wStatus === 'ok' ? '#1dd1a1' : wStatus === 'pending' ? '#ff7675' : null;
            } else {
                const status = getDayStatus(dStr);
                dotColor = status === 'ok' ? '#1dd1a1' : status === 'severe_over' ? '#d63031' : status === 'over' ? '#ff7675' : status === 'severe_low' ? '#f39c12' : status === 'low' ? '#f6e58d' : null;
            }
            
            let dotHtml = dotColor
                ? `<div style="width: 5px; height: 5px; background: ${dotColor}; border-radius: 50%; margin: 3px auto 0;"></div>`
                : '<div style="width: 5px; height: 5px; margin: 3px auto 0;"></div>';
            
            let circleStyle = 'width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; margin: 0 auto; border-radius: 50%;';
            let textStyle = 'color: var(--text-main); font-size: 14px;';
            
            if (isSelected) {
                circleStyle += ' background: var(--accent-primary);';
                textStyle = 'color: white; font-size: 14px; font-weight: 600;';
            } else if (isToday) {
                textStyle = 'color: var(--accent-primary); font-size: 14px; font-weight: 600;';
            }
            
            html += `<div style="cursor: pointer;" onclick="selectLogDate('${dStr}'); closeCalendarModal();"><div style="${circleStyle}"><span style="${textStyle}">${day}</span></div>${dotHtml}</div>`;
        }
        grid.innerHTML = html;

        const legendEl = document.getElementById('calendar-legend');
        if (legendEl) {
            if (isWorkoutView) {
                legendEl.innerHTML = `
                    <span style="color: #ff7675;">● 未完成</span>
                    <span style="color: #1dd1a1;">● 已完成</span>
                `;
            } else {
                legendEl.innerHTML = `
                    <span style="color: #f39c12;">■ 嚴重不足</span>
                      <span style="color: #f6e58d;">■ 不足</span>
                      <span style="color: #1dd1a1;">■ 達標</span>
                      <span style="color: #ff7675;">■ 超標</span>
                      <span style="color: #d63031;">■ 嚴重超標</span>
                `;
            }
        }
    } catch(e) {
        alert("Render calendar error: " + e.message);
    }
}

window.openCalendarModal = openCalendarModal;
window.closeCalendarModal = closeCalendarModal;
window.changeCalendarMonth = changeCalendarMonth;


// Start app
try {
    init();
} catch (e) {
    alert("Startup error: " + e.message + "\n" + e.stack);
}

// Removed Pull to Refresh Logic

// Quick Weight Adjustment
function adjustWeight(amount) {
    const weightInput = document.getElementById('daily-weight');
    if (!weightInput) return;
    let current = parseFloat(weightInput.value);
    if (isNaN(current)) {
        current = userProfile.weight || 70;
    }
    current += amount;
    if (current < 20) current = 20; // sanity check
    
    // Round to 1 decimal place
    current = Math.round(current * 10) / 10;
    weightInput.value = current;
    
    // Trigger the change event to save
    weightInput.dispatchEvent(new Event('change'));
}

const btnWeightMinus = document.getElementById('btn-weight-minus');
if (btnWeightMinus) btnWeightMinus.addEventListener('click', () => adjustWeight(-0.1));

const btnWeightPlus = document.getElementById('btn-weight-plus');
if (btnWeightPlus) btnWeightPlus.addEventListener('click', () => adjustWeight(0.1));

// Quick Burned Calories Adjustment
function adjustBurned(amount) {
    let burnedEl = document.getElementById('cal-burned');
    if (!burnedEl) return;
    let burned = parseFloat(burnedEl.innerText) || 0;
    burned += amount;
    if (burned < 0) burned = 0;
    
    burnedEl.innerText = Math.round(burned);
    
    // Save to daily data
    if (!dailyData[getTodayDateStr()]) {
        dailyData[getTodayDateStr()] = {};
    }
    dailyData[getTodayDateStr()].burned = Math.round(burned);
    
    // Auto sync
    setAndSync('fitness_daily', JSON.stringify(dailyData));
    if (typeof updateDashboard === 'function') updateDashboard();
    if (typeof triggerAutoSync === 'function') triggerAutoSync();
}

const btnBurnedMinus = document.getElementById('btn-burned-minus');
if (btnBurnedMinus) btnBurnedMinus.addEventListener('click', () => adjustBurned(-50));

const btnBurnedPlus = document.getElementById('btn-burned-plus');
if (btnBurnedPlus) btnBurnedPlus.addEventListener('click', () => adjustBurned(50));
