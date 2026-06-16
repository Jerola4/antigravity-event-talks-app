// Application State
let appData = {
    entries: [],
    activeFilter: 'all',
    searchQuery: ''
};

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const retryBtn = document.getElementById('retry-btn');
const refreshSpinner = document.getElementById('refresh-spinner');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search-btn');
const filterBadges = document.querySelectorAll('.filter-badge');

const feedLoading = document.getElementById('feed-loading');
const feedEmpty = document.getElementById('feed-empty');
const feedError = document.getElementById('feed-error');
const feedContainer = document.getElementById('feed-container');

// Stats Elements
const valTotalDays = document.getElementById('val-total-days');
const valFeatures = document.getElementById('val-features');
const valIssues = document.getElementById('val-issues');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const tweetTextarea = document.getElementById('tweet-textarea');
const tweetTypeBadge = document.getElementById('tweet-type-badge');
const tweetLimitBar = document.getElementById('tweet-limit-bar');
const charCounter = document.getElementById('char-counter');
const charWarning = document.getElementById('char-warning');
const closeModalBtn = document.getElementById('close-modal-btn');
const copyTweetBtn = document.getElementById('copy-tweet-btn');
const postTweetBtn = document.getElementById('post-tweet-btn');

// Toast Element Container
const toastContainer = document.getElementById('toast-container');

// Core API Call
async function fetchReleaseNotes(showSpinnerOnly = false) {
    try {
        if (!showSpinnerOnly) {
            showState('loading');
        }
        refreshSpinner.classList.add('spinning');
        refreshBtn.disabled = true;

        const response = await fetch('/api/release-notes');
        if (!response.ok) {
            throw new Error(`Server returned HTTP ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }

        appData.entries = data.entries || [];
        
        // Update stats dashboard
        calculateStats(appData.entries);
        
        // Render
        renderFeed();
        
        showToast('Feed refreshed successfully!', 'success');
    } catch (err) {
        console.error('Error fetching release notes:', err);
        document.getElementById('error-message').textContent = err.message || 'Could not connect to the BigQuery Feed.';
        showState('error');
        showToast('Failed to sync release notes.', 'error');
    } finally {
        refreshSpinner.classList.remove('spinning');
        refreshBtn.disabled = false;
    }
}

// Stats Calculator
function calculateStats(entries) {
    valTotalDays.textContent = entries.length;
    
    let featuresCount = 0;
    let issuesCount = 0;
    
    entries.forEach(entry => {
        entry.updates.forEach(upd => {
            if (upd.type && upd.type.toLowerCase().includes('feature')) {
                featuresCount++;
            } else if (upd.type && (upd.type.toLowerCase().includes('issue') || upd.type.toLowerCase().includes('fix') || upd.type.toLowerCase().includes('bug'))) {
                issuesCount++;
            }
        });
    });
    
    valFeatures.textContent = featuresCount;
    valIssues.textContent = issuesCount;
}

// UI State Manager
function showState(state) {
    feedLoading.style.display = state === 'loading' ? 'block' : 'none';
    feedEmpty.style.display = state === 'empty' ? 'block' : 'none';
    feedError.style.display = state === 'error' ? 'block' : 'none';
    feedContainer.style.display = state === 'feed' ? 'flex' : 'none';
}

// Toast helper
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast`;
    
    const icon = type === 'success' 
        ? '<i class="fa-solid fa-circle-check toast-icon"></i>' 
        : '<i class="fa-solid fa-circle-exclamation toast-icon" style="color:#ef4444"></i>';
        
    toast.innerHTML = `${icon} <span>${message}</span>`;
    toastContainer.appendChild(toast);
    
    // Auto remove toast
    setTimeout(() => {
        toast.style.animation = 'slideInToast 0.3s ease reverse forwards';
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3000);
}

// Rendering Engine
function renderFeed() {
    feedContainer.innerHTML = '';
    
    const filteredEntries = getFilteredData();
    
    if (filteredEntries.length === 0) {
        showState('empty');
        return;
    }
    
    filteredEntries.forEach(entry => {
        // Create Date Group Container
        const dateGroup = document.createElement('div');
        dateGroup.className = 'date-group';
        
        // Date Header
        const dateHeader = document.createElement('div');
        dateHeader.className = 'date-heading';
        dateHeader.innerHTML = `<i class="fa-regular fa-clock"></i> ${entry.date}`;
        dateGroup.appendChild(dateHeader);
        
        // Loop and add updates
        entry.updates.forEach(upd => {
            const card = document.createElement('article');
            const typeClass = getCardTypeClass(upd.type);
            card.className = `update-card ${typeClass}`;
            
            // Generate clean type icon
            const typeIcon = getTypeIcon(upd.type);
            
            card.innerHTML = `
                <div class="card-header">
                    <span class="badge badge-${upd.type.toLowerCase()}">${typeIcon} ${upd.type}</span>
                    <span class="card-date-meta">BigQuery Release</span>
                </div>
                <div class="card-body">
                    ${upd.html}
                </div>
                <div class="card-footer">
                    ${entry.link ? `
                    <a href="${entry.link}" target="_blank" rel="noopener" class="card-action-btn link-btn" title="View official Google Cloud Release Notes website">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i> Docs
                    </a>` : ''}
                    <button class="card-action-btn tweet-btn" title="Compose a Tweet about this update">
                        <i class="fa-brands fa-x-twitter"></i> Share Update
                    </button>
                </div>
            `;
            
            // Add Share listener
            card.querySelector('.tweet-btn').addEventListener('click', () => {
                openTweetComposer(upd, entry.date, entry.link);
            });
            
            dateGroup.appendChild(card);
        });
        
        feedContainer.appendChild(dateGroup);
    });
    
    showState('feed');
}

// Get filtered and searched data matching state
function getFilteredData() {
    const results = [];
    
    appData.entries.forEach(entry => {
        const matchingUpdates = entry.updates.filter(upd => {
            // Check Filter badge match
            const matchesFilter = appData.activeFilter === 'all' || 
                                  upd.type.toLowerCase() === appData.activeFilter.toLowerCase();
                                  
            // Check Text search match
            let matchesSearch = true;
            if (appData.searchQuery) {
                const query = appData.searchQuery.toLowerCase();
                const inText = upd.text.toLowerCase().includes(query);
                const inType = upd.type.toLowerCase().includes(query);
                const inDate = entry.date.toLowerCase().includes(query);
                matchesSearch = inText || inType || inDate;
            }
            
            return matchesFilter && matchesSearch;
        });
        
        if (matchingUpdates.length > 0) {
            results.push({
                ...entry,
                updates: matchingUpdates
            });
        }
    });
    
    return results;
}

// Helpers for type styling
function getCardTypeClass(type) {
    const t = type.toLowerCase();
    if (t.includes('feature')) return 'card-feature';
    if (t.includes('issue') || t.includes('fix') || t.includes('bug')) return 'card-issue';
    if (t.includes('deprecat')) return 'card-deprecation';
    return 'card-general';
}

function getTypeIcon(type) {
    const t = type.toLowerCase();
    if (t.includes('feature')) return '<i class="fa-solid fa-wand-magic-sparkles"></i>';
    if (t.includes('issue') || t.includes('fix') || t.includes('bug')) return '<i class="fa-solid fa-triangle-exclamation"></i>';
    if (t.includes('deprecat')) return '<i class="fa-solid fa-ban"></i>';
    return '<i class="fa-solid fa-circle-info"></i>';
}

// Tweet Composer Logic
function openTweetComposer(update, date, link) {
    // Determine icon/headline based on update type
    let emoji = '📢';
    const typeLower = update.type.toLowerCase();
    if (typeLower.includes('feature')) emoji = '🚀';
    else if (typeLower.includes('issue') || typeLower.includes('bug')) emoji = '⚠️';
    else if (typeLower.includes('deprecat')) emoji = '🚫';
    
    // Construct default template text
    // E.g.: "🚀 BigQuery Feature (June 15, 2026):\nUse Gemini Cloud Assist to analyze SQL queries...\n\nRead more: https://docs.cloud.google.com/bigquery/docs/release-notes#June_15_2026"
    let presetText = `${emoji} BigQuery ${update.type} (${date}):\n`;
    
    // Snip/truncate description clean text to fit 140 chars first
    let cleanText = update.text;
    if (cleanText.length > 180) {
        cleanText = cleanText.substring(0, 177) + '...';
    }
    
    presetText += cleanText;
    
    if (link) {
        presetText += `\n\n🔗 ${link}`;
    }
    
    tweetTextarea.value = presetText;
    tweetTypeBadge.className = `textarea-badge badge-${update.type.toLowerCase()}`;
    tweetTypeBadge.textContent = update.type;
    
    updateCharCounter();
    
    tweetModal.classList.add('active');
}

function updateCharCounter() {
    const count = tweetTextarea.value.length;
    charCounter.textContent = `${count} / 280`;
    
    // Calculate percentage width for visual limit bar
    const percentage = Math.min((count / 280) * 100, 100);
    tweetLimitBar.style.width = `${percentage}%`;
    
    if (count > 280) {
        tweetLimitBar.classList.add('warning');
        charCounter.classList.add('warning');
        charWarning.style.display = 'inline-flex';
    } else {
        tweetLimitBar.classList.remove('warning');
        charCounter.classList.remove('warning');
        charWarning.style.display = 'none';
    }
}

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    // Fetch feed on load
    fetchReleaseNotes();
    
    // Refresh handler
    refreshBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });
    
    retryBtn.addEventListener('click', () => {
        fetchReleaseNotes();
    });
    
    // Search input handler
    searchInput.addEventListener('input', (e) => {
        appData.searchQuery = e.target.value;
        if (appData.searchQuery.trim().length > 0) {
            clearSearchBtn.style.display = 'block';
        } else {
            clearSearchBtn.style.display = 'none';
        }
        renderFeed();
    });
    
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        appData.searchQuery = '';
        clearSearchBtn.style.display = 'none';
        renderFeed();
    });
    
    // Filter badges selection
    filterBadges.forEach(badge => {
        badge.addEventListener('click', (e) => {
            filterBadges.forEach(b => b.classList.remove('active'));
            badge.classList.add('active');
            
            appData.activeFilter = badge.getAttribute('data-filter');
            renderFeed();
        });
    });
    
    // Modal controls
    closeModalBtn.addEventListener('click', () => {
        tweetModal.classList.remove('active');
    });
    
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            tweetModal.classList.remove('active');
        }
    });
    
    tweetTextarea.addEventListener('input', updateCharCounter);
    
    // Copy tweet text
    copyTweetBtn.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(tweetTextarea.value);
            showToast('Tweet copied to clipboard!');
        } catch (err) {
            console.error('Could not copy text: ', err);
            // Fallback selection copy
            tweetTextarea.select();
            document.execCommand('copy');
            showToast('Tweet copied to clipboard!');
        }
    });
    
    // Post tweet intent to X/Twitter
    postTweetBtn.addEventListener('click', () => {
        const text = tweetTextarea.value;
        const twitterIntentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
        tweetModal.classList.remove('active');
        showToast('Redirected to X Composer!');
    });
});
