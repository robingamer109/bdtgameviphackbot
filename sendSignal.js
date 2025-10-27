// ==============================================================
// ⚠️ আপনার Bot API Token এবং Chat ID এখানে সেট করুন
const BOT_TOKEN = "8451758265:AAE59kkZqp7R7A-riOyDVlpZ5_Ljj6Vfc3E";
const CHAT_ID = "8144167685";
// ==============================================================

const API_URL = "https://draw.ar-lottery01.com/WinGo/WinGo_1M/GetHistoryIssuePage.json";
const axios = require('axios');
const fs = require('fs');

// ডেটা সংরক্ষণের জন্য ফাইল পাথ
// Render-এ ফাইল সিস্টেমে লেখা কিছুটা ঝুঁকিপূর্ণ, কিন্তু Cron Job এর জন্য এটি সহজতম ট্র্যাকিং পদ্ধতি।
const TRACKER_FILE = 'last_sent_issue.txt';


/**
 * ঐতিহাসিক ডেটার উপর ভিত্তি করে পরবর্তী সিগন্যাল তৈরি করে।
 */
function ultraAIPredict(history) {
    if (!history || history.length < 3) {
        return { prediction: "WAITING", number: null };
    }
    let recentResults = history.slice(0, 3);
    let bigCount = 0;
    let smallCount = 0;

    for (let result of recentResults) {
        try {
            let num = parseInt(result.number);
            if (num >= 5) {
                bigCount += 1;
            } else {
                smallCount += 1;
            }
        } catch (e) {
            continue;
        }
    }

    let prediction;
    if (bigCount > smallCount) {
        prediction = "SMALL"; 
    } else if (smallCount > bigCount) {
        prediction = "BIG"; 
    } else {
        prediction = (Math.random() > 0.5) ? "BIG" : "SMALL";
    }
    
    let predictedNumber;
    if (prediction === "BIG") {
        predictedNumber = Math.floor(Math.random() * 5) + 5; 
    } else {
        predictedNumber = Math.floor(Math.random() * 5);      
    }
    
    return { prediction, number: predictedNumber };
}

/**
 * Telegram HTML Message তৈরি করা (সাপোর্টেড ট্যাগ ব্যবহার করে)
 */
function createTelegramMessage(nextIssue, signal) {
    const bigSmall = signal.prediction;
    const number = signal.number;

    let statusEmoji = (bigSmall === "BIG") ? "🟢" : (bigSmall === "SMALL") ? "🔴" : "🟡";
    let colorText = (bigSmall === "BIG") ? "Big" : (bigSmall === "SMALL") ? "Small" : "Wait";
    
    const issueShort = nextIssue.slice(-5);

    // Telegram Bot API-এর জন্য সমর্থিত HTML ব্যবহার
    const htmlMessage = `
<b>${statusEmoji} BDT Game Signal ${statusEmoji}</b>

<b>Period:</b> <code>${issueShort}</code>
<b>Predict:</b> <b><ins>${colorText}</ins></b>
<b>Number:</b> <b>${number}</b>

<b>💡 Note:</b> Use 3x to 5x funds. Follow the plan.
    `;
    return htmlMessage;
}

/**
 * Telegram-এ মেসেজ পাঠানো
 */
async function sendTelegramMessage(messageText) {
    const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
    const payload = {
        chat_id: CHAT_ID,
        text: messageText,
        parse_mode: 'HTML' 
    };

    try {
        const response = await axios.post(TELEGRAM_API, payload);
        return response.data;
    } catch (error) {
        console.error("❌ Telegram Error:", error.response ? error.response.data : error.message);
        return { ok: false, description: "Telegram API failed" };
    }
}

/**
 * ট্র্যাকিং ফাইল থেকে শেষ পাঠানো Issue Numberটি লোড করে
 */
function loadLastSentIssue() {
    try {
        if (fs.existsSync(TRACKER_FILE)) {
            return fs.readFileSync(TRACKER_FILE, 'utf8').trim();
        }
    } catch (e) {
        console.error("Error reading tracker file:", e.message);
    }
    return null;
}

/**
 * ট্র্যাকিং ফাইলে নতুন Issue Numberটি সংরক্ষণ করে
 */
function saveLastSentIssue(issueNumber) {
    try {
        fs.writeFileSync(TRACKER_FILE, issueNumber, 'utf8');
        console.log(`✅ Tracker updated to ${issueNumber}`);
    } catch (e) {
        console.error("Error writing tracker file:", e.message);
    }
}

// ==============================================================
// মূল ফাংশন
// ==============================================================
async function main() {
    console.log(`[${new Date().toISOString()}] Starting signal check...`);
    
    // 1. শেষ পাঠানো Issue Numberটি লোড করুন
    const lastSentIssue = loadLastSentIssue();

    // 2. API থেকে ইতিহাস ডেটা আনুন
    let history;
    try {
        const response = await axios.get(`${API_URL}?ts=${Date.now()}`);
        history = response.data?.data?.list || [];
    } catch (e) {
        console.error("❌ API Fetch Error: Data could not be loaded.");
        return;
    }
    
    if (history.length === 0) {
        console.log("🟡 API: No history data found.");
        return;
    }

    // 3. পরবর্তী পিরিয়ড গণনা
    const currentIssue = history[0].issueNumber;
    const nextIssueFull = String(BigInt(currentIssue) + 1n);

    // 4. ট্র্যাকিং চেক
    if (lastSentIssue === nextIssueFull) {
        console.log(`🟡 Already sent: Signal for issue ${nextIssueFull} has been sent.`);
        return;
    }

    // 5. সিগন্যাল তৈরি করুন
    const signal = ultraAIPredict(history);

    // 6. Telegram মেসেজ তৈরি করুন
    const messageToSend = createTelegramMessage(nextIssueFull, signal);
    console.log(`🟢 Signal ready for ${nextIssueFull.slice(-5)}: ${signal.prediction}`);

    // 7. Telegram-এ মেসেজ পাঠান
    const telegramResponse = await sendTelegramMessage(messageToSend);

    if (telegramResponse.ok) {
        // 8. সফল হলে ট্র্যাক আপডেট করুন
        saveLastSentIssue(nextIssueFull);
        console.log(`✅ Success: Signal sent for ${nextIssueFull.slice(-5)} to Telegram.`);
    } else {
        console.error(`❌ Signal NOT sent. Telegram response: ${telegramResponse.description}`);
    }
}

main();