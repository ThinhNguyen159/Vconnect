const fs = require('fs');
const path = require('path');

// 1. Load data from the 4 JSON parts
const partsDir = path.join(__dirname, 'public');
const creatorMap = new Map(); // handle (lowercase) -> full data

for (let i = 1; i <= 4; i++) {
    const filePath = path.join(partsDir, `creators_part_${i}.json`);
    if (fs.existsSync(filePath)) {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        data.forEach(item => {
            const tiktok = item.social_accounts.find(s => s.platform === 'TikTok');
            if (tiktok) {
                const handle = tiktok.profile_url.split('@')[1]?.split('?')[0]?.replace(/\/$/, '').toLowerCase();
                if (handle) {
                    creatorMap.set(handle, item);
                }
            }
        });
    }
}

// 2. Load celebrity creators from scripts/injectAllCreators.cjs if it exists
const injectPath = path.join(__dirname, 'scripts', 'injectAllCreators.cjs');
if (fs.existsSync(injectPath)) {
    try {
        const { creators: celebCreators } = require(injectPath);
        if (celebCreators) {
            celebCreators.forEach(celeb => {
                const handle = celeb.handle.replace('@', '').toLowerCase();
                // Merge or add celebrity data
                if (!creatorMap.has(handle)) {
                    creatorMap.set(handle, {
                        full_name: celeb.name,
                        social_accounts: [{ platform: 'TikTok', profile_url: `https://www.tiktok.com/@${handle}` }],
                        follower_count: parseInt(celeb.followers.replace('K', '000').replace('M', '000000')),
                        engagement_rate: parseFloat(celeb.engagement) / 100,
                        category: celeb.category,
                        is_featured: celeb.is_featured || false,
                        tags: celeb.tags
                    });
                }
            });
        }
    } catch (e) {
        console.error('Error loading celebrity creators:', e.message);
    }
}

// 3. Load the new upload-creators.js list
const uploadPath = path.join(__dirname, 'upload-creators.js');
const uploadData = JSON.parse(fs.readFileSync(uploadPath, 'utf8'));
const finalCreators = new Map(); // handle -> final data

uploadData.forEach(obj => {
    // Each object has one key-value pair, the value is the profile URL
    const urls = Object.values(obj);
    urls.forEach(url => {
        if (!url || typeof url !== 'string') return;
        if (!url.includes('tiktok.com/@')) return;
        
        // Clean the URL from newlines or extra spaces that might have come from the JSON
        const cleanUrl = url.replace(/\s+/g, '').trim();
        const handleMatch = cleanUrl.match(/@([a-zA-Z0-9._-]+)/);
        const handle = handleMatch ? handleMatch[1].toLowerCase() : null;
        
        if (!handle) return;

        if (finalCreators.has(handle)) return; // Already processed

        if (creatorMap.has(handle)) {
            finalCreators.set(handle, creatorMap.get(handle));
        } else {
            // New creator not in our JSON data - provide defaults
            finalCreators.set(handle, {
                full_name: handle.charAt(0).toUpperCase() + handle.slice(1),
                social_accounts: [{ platform: 'TikTok', profile_url: `https://www.tiktok.com/@${handle}` }],
                follower_count: 0,
                engagement_rate: 0,
                category: 'Beauty & Lifestyle',
                is_featured: false,
                tags: ['Beauty', 'Lifestyle', 'KOL']
            });
        }
    });
});

// 4. Generate SQL
function formatFollowers(count) {
    if (count >= 1000000) return (count / 1000000).toFixed(1) + 'M';
    if (count >= 1000) return (count / 1000).toFixed(0) + 'K';
    return count.toString();
}

function formatTags(tags) {
    if (!tags || !Array.isArray(tags)) return "ARRAY['Beauty','Lifestyle','KOL']";
    return `ARRAY[${tags.map(t => `'${t.replace(/'/g, "''")}'`).join(',')}]`;
}

let sql = `-- Consolidated Import Script\n-- Generated on: ${new Date().toISOString()}\n\n`;
sql += `INSERT INTO creators (id, name, handle, avatar, category, followers, engagement, platform, location, bio, tags, is_featured)\nVALUES\n`;

const values = [];
finalCreators.forEach((data, handle) => {
    const id = `creator-${handle.replace(/[^a-z0-9]/g, '-')}`;
    const name = data.full_name.replace(/'/g, "''");
    const avatar = `https://unavatar.io/tiktok/${handle}`;
    const category = (data.category || 'Beauty & Lifestyle').replace(/'/g, "''");
    const followers = formatFollowers(data.follower_count || 0);
    const engagement = ((data.engagement_rate || 0) * 100).toFixed(1) + '%';
    const tags = formatTags(data.tags);
    const isFeatured = data.is_featured || false;
    const bio = `Nhà sáng tạo nội dung ${category} nổi bật trên TikTok.`.replace(/'/g, "''");

    values.push(`('${id}', '${name}', '@${handle}', '${avatar}', '${category}', '${followers}', '${engagement}', 'TikTok', 'Toàn quốc', '${bio}', ${tags}, ${isFeatured})`);
});

sql += values.join(',\n') + '\n';
sql += `ON CONFLICT (id) DO UPDATE SET\n`;
sql += `    name = EXCLUDED.name,\n`;
sql += `    avatar = EXCLUDED.avatar,\n`;
sql += `    category = EXCLUDED.category,\n`;
sql += `    handle = EXCLUDED.handle,\n`;
sql += `    followers = EXCLUDED.followers,\n`;
sql += `    engagement = EXCLUDED.engagement,\n`;
sql += `    tags = EXCLUDED.tags,\n`;
sql += `    is_featured = EXCLUDED.is_featured;`;

fs.writeFileSync('creators_import_v3.sql', sql);
console.log(`Successfully generated SQL for ${values.length} creators in creators_import_v3.sql`);
