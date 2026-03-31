const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// RAILWAY VOLUME YOLU: Railway üzerindeki kalıcı disk yolu.
// Eğer yereldeysen 'database/bins.json', Railway'deysen '/app/database/bins.json' kullanılır.
const DB_PATH = process.env.RAILWAY_VOLUME_MOUNT_PATH 
    ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'bins.json')
    : path.join(__dirname, 'database', 'bins.json');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// DB Klasörü ve Dosyası Kontrolü (Railway'de Volume oluşturduğunda otomatik klasör gelir)
const dbFolder = path.dirname(DB_PATH);
if (!fs.existsSync(dbFolder)) fs.mkdirSync(dbFolder, { recursive: true });
if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, JSON.stringify({}), 'utf8');

// Veritabanı Yükle
const loadDB = () => {
    try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); } 
    catch (e) { return {}; }
};

// Veritabanı Kaydet
const saveDB = (data) => fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');

// 24 Karakterlik Profesyonel Hex ID üretici
const generateProId = () => crypto.randomBytes(12).toString('hex');

// --- API ROTLARI ---

// 1. Yeni Bin Oluştur (POST)
app.post('/api/v1/bins', (req, res) => {
    const { data, masterKey, name } = req.body;
    const binId = generateProId(); 
    
    const db = loadDB();
    db[binId] = {
        id: binId,
        name: name || "Adsız Havuz",
        data: data || {},
        masterKey: masterKey || 'default',
        updated: new Date().toISOString(),
        created: new Date().toISOString()
    };
    
    saveDB(db);
    res.status(201).json({ success: true, id: binId, name: db[binId].name, message: "Bin Created on Disk" });
});

// 2. Bin Verisi Oku (GET)
app.get('/api/v1/bins/:id', (req, res) => {
    const { id } = req.params;
    const db = loadDB();
    
    if (!db[id]) return res.status(404).json({ success: false, message: "Not Found" });
    res.json({ name: db[id].name, data: db[id].data, time: db[id].created });
});

// 3. Bin Güncelle (PUT)
app.put('/api/v1/bins/:id', (req, res) => {
    const { id } = req.params;
    const { data, masterKey, name } = req.body;
    const db = loadDB();
    
    if (!db[id]) return res.status(404).json({ success: false, message: "Not Found" });
    if (db[id].masterKey !== masterKey) return res.status(401).json({ success: false, message: "Unauthorized" });
    
    if (name) db[id].name = name;
    db[id].data = data;
    db[id].updated = new Date().toISOString();
    
    saveDB(db);
    res.json({ success: true, message: "Updated on Disk" });
});

// 4. Kullanıcı Binlerini Listele (MasterKey ile Çekim)
app.get('/api/v1/user-bins/:masterKey', (req, res) => {
    const { masterKey } = req.params;
    const db = loadDB();
    
    const userBins = Object.values(db)
        .filter(b => b.masterKey === masterKey)
        .map(b => ({
            id: b.id,
            name: b.name,
            time: b.created
        }))
        .reverse(); // En yeniden eskiye
        
    res.json(userBins);
});

app.listen(PORT, () => {
    console.log(`ATA JSON CLOUD Railway Disk Sistemi Aktif: http://localhost:${PORT}`);
});

module.exports = app;
