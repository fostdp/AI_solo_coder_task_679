const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const AstronomicalClockFramework = require('./models/AstronomicalClockFramework');

const app = express();
const PORT = 3001;

const db = new Database('./escapement.db');

db.exec(`
    CREATE TABLE IF NOT EXISTS hydraulic_params (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        flow_rate REAL NOT NULL,
        fork_angle REAL NOT NULL,
        wheel_radius REAL NOT NULL DEFAULT 1.5,
        vessel_count INTEGER NOT NULL DEFAULT 36,
        vessel_capacity REAL NOT NULL DEFAULT 0.5,
        water_density REAL NOT NULL DEFAULT 1000,
        gravity REAL NOT NULL DEFAULT 9.81,
        backlash REAL NOT NULL DEFAULT 0.5,
        clepsydra_area REAL NOT NULL DEFAULT 0.1,
        outlet_area REAL NOT NULL DEFAULT 0.0001,
        initial_clepsydra_level REAL NOT NULL DEFAULT 2.0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS timing_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        param_id INTEGER,
        flow_rate REAL NOT NULL,
        fork_angle REAL NOT NULL,
        wheel_speed_rpm REAL NOT NULL,
        tick_interval_ms REAL NOT NULL,
        timing_error_ms REAL NOT NULL,
        water_level REAL NOT NULL,
        torque REAL NOT NULL,
        is_locked INTEGER NOT NULL DEFAULT 0,
        elapsed_sim_time REAL NOT NULL,
        clepsydra_water_level REAL NOT NULL,
        actual_flow_rate REAL NOT NULL,
        backlash_error_ms REAL NOT NULL,
        hydraulic_error_ms REAL NOT NULL,
        vessel_water_levels TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (param_id) REFERENCES hydraulic_params(id)
    );

    CREATE TABLE IF NOT EXISTS ancient_timers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        dynasty TEXT NOT NULL,
        year INTEGER,
        inventor TEXT,
        description TEXT,
        daily_error_seconds REAL,
        accuracy_rating TEXT,
        mechanism_type TEXT,
        historical_significance TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS precision_analysis (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        param_id INTEGER,
        analysis_type TEXT NOT NULL,
        sample_count INTEGER NOT NULL,
        avg_daily_error REAL,
        min_daily_error REAL,
        max_daily_error REAL,
        std_dev_error REAL,
        stability_index REAL,
        backlash_sensitivity REAL,
        hydraulic_stability REAL,
        optimal_backlash REAL,
        optimal_flow_rate REAL,
        analysis_data TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (param_id) REFERENCES hydraulic_params(id)
    );
`);

const ancientTimersData = [
    {
        name: '水运仪象台',
        dynasty: '北宋',
        year: 1088,
        inventor: '苏颂、韩公廉',
        description: '世界上最古老的天文钟之一，集天文观测、星象演示和自动计时于一体',
        daily_error_seconds: 100,
        accuracy_rating: '高精度',
        mechanism_type: '水力擒纵',
        historical_significance: '现代钟表擒纵机构的先驱'
    },
    {
        name: '铜壶滴漏',
        dynasty: '元代',
        year: 1316,
        inventor: '官方造作局',
        description: '多级受水壶组成的漏刻计时系统，日误差约数分钟',
        daily_error_seconds: 300,
        accuracy_rating: '中等精度',
        mechanism_type: '多级漏壶',
        historical_significance: '现存最完整的古代漏刻系统'
    },
    {
        name: '张衡浑天仪',
        dynasty: '东汉',
        year: 117,
        inventor: '张衡',
        description: '水力驱动的天文仪器，演示天体运动',
        daily_error_seconds: 500,
        accuracy_rating: '观测级',
        mechanism_type: '水力齿轮',
        historical_significance: '最早的水力天文仪器'
    },
    {
        name: '一行水运浑天俯视图',
        dynasty: '唐代',
        year: 725,
        inventor: '一行、梁令瓒',
        description: '水力驱动，带有自动报时装置的天文仪器',
        daily_error_seconds: 200,
        accuracy_rating: '中高精度',
        mechanism_type: '水力齿轮报时',
        historical_significance: '最早的自动报时装置'
    },
    {
        name: '沙漏',
        dynasty: '元代',
        year: 1360,
        inventor: '詹希元',
        description: '沙流驱动的机械计时器，名为"五轮沙漏"',
        daily_error_seconds: 180,
        accuracy_rating: '中高精度',
        mechanism_type: '沙流齿轮',
        historical_significance: '最早的机械钟之一'
    },
    {
        name: '圭表',
        dynasty: '周代',
        year: -1000,
        inventor: '周公',
        description: '利用日影测量时间和节气的天文仪器',
        daily_error_seconds: 60,
        accuracy_rating: '极高精度',
        mechanism_type: '日影观测',
        historical_significance: '最古老的计时仪器'
    }
];

const timerCount = db.prepare("SELECT COUNT(*) as count FROM ancient_timers").get();
if (timerCount.count === 0) {
    const insertTimer = db.prepare(`
        INSERT INTO ancient_timers 
        (name, dynasty, year, inventor, description, daily_error_seconds, 
         accuracy_rating, mechanism_type, historical_significance)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    ancientTimersData.forEach(timer => {
        insertTimer.run(
            timer.name, timer.dynasty, timer.year, timer.inventor,
            timer.description, timer.daily_error_seconds, timer.accuracy_rating,
            timer.mechanism_type, timer.historical_significance
        );
    });
    console.log('古代计时器数据库初始化完成');
}

app.use(express.json());

function calculatePhysics(params, waterLevel, elapsedTime, clepsydraWaterLevel, vesselWaterLevels) {
    return AstronomicalClockFramework.calculatePhysics(
        params, waterLevel, elapsedTime, clepsydraWaterLevel, vesselWaterLevels
    );
}

app.get('/api/params', (req, res) => {
    const params = db.prepare("SELECT * FROM hydraulic_params ORDER BY id DESC LIMIT 1").get();
    if (params) {
        res.json(params);
    } else {
        res.json({
            id: null,
            name: 'default',
            flow_rate: 0.005,
            fork_angle: 45,
            wheel_radius: 1.5,
            vessel_count: 36,
            vessel_capacity: 0.5,
            water_density: 1000,
            gravity: 9.81,
            backlash: 0.5,
            clepsydra_area: 0.1,
            outlet_area: 0.0001,
            initial_clepsydra_level: 2.0
        });
    }
});

app.post('/api/params', (req, res) => {
    const { name, flow_rate, fork_angle, wheel_radius, vessel_count, vessel_capacity, water_density, gravity, backlash, clepsydra_area, outlet_area, initial_clepsydra_level } = req.body;
    
    const stmt = db.prepare(`
        INSERT INTO hydraulic_params 
        (name, flow_rate, fork_angle, wheel_radius, vessel_count, vessel_capacity, water_density, gravity, backlash, clepsydra_area, outlet_area, initial_clepsydra_level)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const result = stmt.run(
        name || 'default',
        flow_rate,
        fork_angle,
        wheel_radius,
        vessel_count,
        vessel_capacity,
        water_density,
        gravity,
        backlash !== undefined ? backlash : 0.5,
        clepsydra_area !== undefined ? clepsydra_area : 0.1,
        outlet_area !== undefined ? outlet_area : 0.0001,
        initial_clepsydra_level !== undefined ? initial_clepsydra_level : 2.0
    );
    
    res.json({ id: result.lastInsertRowid, ...req.body });
});

app.put('/api/params/:id', (req, res) => {
    const { id } = req.params;
    const { name, flow_rate, fork_angle, wheel_radius, vessel_count, vessel_capacity, water_density, gravity, backlash, clepsydra_area, outlet_area, initial_clepsydra_level } = req.body;
    
    const stmt = db.prepare(`
        UPDATE hydraulic_params SET
            name = ?, flow_rate = ?, fork_angle = ?, wheel_radius = ?,
            vessel_count = ?, vessel_capacity = ?, water_density = ?, gravity = ?,
            backlash = ?, clepsydra_area = ?, outlet_area = ?, initial_clepsydra_level = ?
        WHERE id = ?
    `);
    
    const result = stmt.run(
        name || 'default',
        flow_rate,
        fork_angle,
        wheel_radius,
        vessel_count,
        vessel_capacity,
        water_density,
        gravity,
        backlash !== undefined ? backlash : 0.5,
        clepsydra_area !== undefined ? clepsydra_area : 0.1,
        outlet_area !== undefined ? outlet_area : 0.0001,
        initial_clepsydra_level !== undefined ? initial_clepsydra_level : 2.0,
        id
    );
    
    if (result.changes > 0) {
        res.json({ id, ...req.body });
    } else {
        res.status(404).json({ error: 'Parameter set not found' });
    }
});

app.post('/api/simulate', (req, res) => {
    const { params, water_level, elapsed_time, clepsydra_water_level, vessel_water_levels } = req.body;
    let vesselLevels = vessel_water_levels;
    if (typeof vesselLevels === 'string') {
        try {
            vesselLevels = JSON.parse(vesselLevels);
        } catch (e) {
            vesselLevels = null;
        }
    }
    const physics = calculatePhysics(params, water_level, elapsed_time, clepsydra_water_level, vesselLevels);
    res.json(physics);
});

app.post('/api/framework/state', (req, res) => {
    const { params, water_level, clepsydra_water_level, vessel_water_levels } = req.body;
    let vesselLevels = vessel_water_levels;
    if (typeof vesselLevels === 'string') {
        try {
            vesselLevels = JSON.parse(vesselLevels);
        } catch (e) {
            vesselLevels = null;
        }
    }
    
    const clock = new AstronomicalClockFramework(params);
    clock.setTotalWater(water_level || 0);
    clock.setClepsydraWaterLevel(clepsydra_water_level || params.initial_clepsydra_level);
    if (vesselLevels) {
        clock.setVesselWaterLevels(vesselLevels);
    }
    
    res.json(clock.getFullState());
});

app.get('/api/snapshots', (req, res) => {
    const limit = req.query.limit || 100;
    const snapshots = db.prepare("SELECT * FROM timing_snapshots ORDER BY id DESC LIMIT ?").all(limit);
    res.json(snapshots);
});

app.post('/api/snapshots', (req, res) => {
    const {
        param_id, flow_rate, fork_angle, wheel_speed_rpm, tick_interval_ms,
        timing_error_ms, water_level, torque, is_locked, elapsed_sim_time,
        clepsydra_water_level, actual_flow_rate, backlash_error_ms, hydraulic_error_ms,
        vessel_water_levels
    } = req.body;
    
    const stmt = db.prepare(`
        INSERT INTO timing_snapshots
        (param_id, flow_rate, fork_angle, wheel_speed_rpm, tick_interval_ms,
         timing_error_ms, water_level, torque, is_locked, elapsed_sim_time,
         clepsydra_water_level, actual_flow_rate, backlash_error_ms, hydraulic_error_ms,
         vessel_water_levels)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    let vwlJson = vessel_water_levels;
    if (vwlJson && typeof vwlJson !== 'string') {
        vwlJson = JSON.stringify(vwlJson);
    }
    
    const result = stmt.run(
        param_id || null,
        flow_rate,
        fork_angle,
        wheel_speed_rpm,
        tick_interval_ms,
        timing_error_ms,
        water_level,
        torque,
        is_locked,
        elapsed_sim_time,
        clepsydra_water_level !== undefined ? clepsydra_water_level : 0,
        actual_flow_rate !== undefined ? actual_flow_rate : flow_rate,
        backlash_error_ms !== undefined ? backlash_error_ms : 0,
        hydraulic_error_ms !== undefined ? hydraulic_error_ms : 0,
        vwlJson || null
    );
    
    res.json({ id: result.lastInsertRowid, ...req.body });
});

app.get('/api/params/all', (req, res) => {
    const params = db.prepare("SELECT * FROM hydraulic_params ORDER BY created_at DESC").all();
    res.json(params);
});

app.get('/api/ancient-timers', (req, res) => {
    const { dynasty, mechanism_type } = req.query;
    let query = "SELECT * FROM ancient_timers";
    const conditions = [];
    const values = [];
    
    if (dynasty) {
        conditions.push("dynasty LIKE ?");
        values.push(`%${dynasty}%`);
    }
    if (mechanism_type) {
        conditions.push("mechanism_type LIKE ?");
        values.push(`%${mechanism_type}%`);
    }
    
    if (conditions.length > 0) {
        query += " WHERE " + conditions.join(" AND ");
    }
    query += " ORDER BY year ASC";
    
    const timers = db.prepare(query).all(...values);
    res.json(timers);
});

app.get('/api/ancient-timers/:id', (req, res) => {
    const timer = db.prepare("SELECT * FROM ancient_timers WHERE id = ?").get(req.params.id);
    if (timer) {
        res.json(timer);
    } else {
        res.status(404).json({ error: 'Timer not found' });
    }
});

app.post('/api/precision/analyze', (req, res) => {
    const { params, analysis_type, samples } = req.body;
    const sampleCount = samples || 50;
    
    const analysisData = [];
    const dailyErrors = [];
    
    for (let i = 0; i < sampleCount; i++) {
        const testBacklash = params.backlash + (Math.random() - 0.5) * 2;
        const testFlowRate = params.flow_rate * (0.8 + Math.random() * 0.4);
        const testClepsydraLevel = params.initial_clepsydra_level * (0.5 + Math.random() * 0.5);
        
        const testParams = { ...params, backlash: testBacklash, flow_rate: testFlowRate };
        const result = AstronomicalClockFramework.calculatePhysics(
            testParams, 1.0 + i * 0.1, 0, testClepsydraLevel, null
        );
        
        const dailyError = (result.timing_error_ms * 86400 / 1000);
        dailyErrors.push(dailyError);
        analysisData.push({
            sample: i,
            backlash: testBacklash,
            flow_rate: testFlowRate,
            clepsydra_level: testClepsydraLevel,
            daily_error: dailyError,
            actual_flow_rate: result.actual_flow_rate,
            backlash_error_ms: result.backlash_error_ms,
            hydraulic_error_ms: result.hydraulic_error_ms
        });
    }
    
    const avgError = dailyErrors.reduce((a, b) => a + b, 0) / dailyErrors.length;
    const minError = Math.min(...dailyErrors);
    const maxError = Math.max(...dailyErrors);
    const variance = dailyErrors.reduce((a, b) => a + Math.pow(b - avgError, 2), 0) / dailyErrors.length;
    const stdDev = Math.sqrt(variance);
    const stabilityIndex = 1 - (stdDev / Math.abs(avgError));
    
    const baseBacklash = params.backlash;
    const sensitivityTest = [];
    for (let i = 0; i < 10; i++) {
        const bl = i * 0.5;
        const r = AstronomicalClockFramework.calculatePhysics(
            { ...params, backlash: bl }, 1.0, 0, params.initial_clepsydra_level, null
        );
        sensitivityTest.push({ backlash: bl, error: r.timing_error_ms * 86400 / 1000 });
    }
    const backlashSensitivity = (sensitivityTest[9].error - sensitivityTest[0].error) / 
                                (sensitivityTest[9].backlash - sensitivityTest[0].backlash);
    
    const hydraulicTest = [];
    for (let i = 0; i < 10; i++) {
        const level = 2.0 - i * 0.2;
        const r = AstronomicalClockFramework.calculatePhysics(
            params, 1.0, 0, level, null
        );
        hydraulicTest.push({ level: level, flow_rate: r.actual_flow_rate });
    }
    const hydraulicStability = 1 - (Math.abs(hydraulicTest[9].flow_rate - hydraulicTest[0].flow_rate) / hydraulicTest[0].flow_rate);
    
    let optimalBacklash = params.backlash;
    let minErr = Infinity;
    for (let i = 0; i <= 50; i++) {
        const bl = i * 0.1;
        const r = AstronomicalClockFramework.calculatePhysics(
            { ...params, backlash: bl }, 1.0, 0, params.initial_clepsydra_level, null
        );
        const err = r.timing_error_ms * 86400 / 1000;
        if (err < minErr) {
            minErr = err;
            optimalBacklash = bl;
        }
    }
    
    const analysis = {
        analysis_type: analysis_type || 'comprehensive',
        sample_count: sampleCount,
        avg_daily_error: avgError,
        min_daily_error: minError,
        max_daily_error: maxError,
        std_dev_error: stdDev,
        stability_index: Math.max(0, Math.min(1, stabilityIndex)),
        backlash_sensitivity: backlashSensitivity,
        hydraulic_stability: Math.max(0, Math.min(1, hydraulicStability)),
        optimal_backlash: optimalBacklash,
        optimal_flow_rate: params.flow_rate,
        analysis_data: JSON.stringify({
            sensitivity_test: sensitivityTest,
            hydraulic_test: hydraulicTest,
            full_samples: analysisData
        })
    };
    
    const stmt = db.prepare(`
        INSERT INTO precision_analysis
        (param_id, analysis_type, sample_count, avg_daily_error, min_daily_error,
         max_daily_error, std_dev_error, stability_index, backlash_sensitivity,
         hydraulic_stability, optimal_backlash, optimal_flow_rate, analysis_data)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const result = stmt.run(
        null, analysis.analysis_type, analysis.sample_count,
        analysis.avg_daily_error, analysis.min_daily_error, analysis.max_daily_error,
        analysis.std_dev_error, analysis.stability_index, analysis.backlash_sensitivity,
        analysis.hydraulic_stability, analysis.optimal_backlash, analysis.optimal_flow_rate,
        analysis.analysis_data
    );
    
    res.json({
        id: result.lastInsertRowid,
        ...analysis,
        analysis_data: {
            sensitivity_test: sensitivityTest,
            hydraulic_test: hydraulicTest,
            full_samples: analysisData
        }
    });
});

app.get('/api/precision/history', (req, res) => {
    const limit = req.query.limit || 20;
    const analyses = db.prepare("SELECT * FROM precision_analysis ORDER BY id DESC LIMIT ?").all(limit);
    res.json(analyses.map(a => ({
        ...a,
        analysis_data: a.analysis_data ? JSON.parse(a.analysis_data) : null
    })));
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
    console.log(`水运仪象台擒纵模拟服务器运行在 http://localhost:${PORT}`);
    console.log(`注意: 端口从3000改为3001，避免与其他应用冲突`);
});
