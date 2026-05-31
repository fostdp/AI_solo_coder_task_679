const http = require('http');

const BASE_URL = 'localhost';
const PORT = 3001;

function postRequest(path, data) {
    return new Promise((resolve, reject) => {
        const postData = JSON.stringify(data);
        const options = {
            hostname: BASE_URL,
            port: PORT,
            path: path,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        };
        
        const req = http.request(options, (res) => {
            let responseData = '';
            res.on('data', (chunk) => { responseData += chunk; });
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(responseData);
                    resolve(parsed);
                } catch (e) {
                    reject(new Error(`JSON解析失败: ${e.message}\n原始数据: ${responseData.substring(0, 200)}`));
                }
            });
        });
        
        req.on('error', (e) => { reject(e); });
        req.write(postData);
        req.end();
    });
}

function assert(condition, message) {
    return { pass: condition, message: message };
}

function formatNumber(num, decimals = 2) {
    return Number(num).toFixed(decimals);
}

async function test1_backlash_error() {
    console.log('='.repeat(70));
    console.log('测试1: 擒纵间隙从0到2mm变化时日误差是否增加');
    console.log('='.repeat(70));
    console.log('说明: 间隙以角度°为单位，1°≈17.4mm（在半径1.5m处的弧长）');
    console.log('      测试范围: 0° ~ 2° (对应0mm ~ 34.9mm)');
    console.log('');
    
    const baseParams = {
        flow_rate: 0.005,
        fork_angle: 45,
        wheel_radius: 1.5,
        vessel_count: 36,
        vessel_capacity: 0.5,
        water_density: 1000,
        gravity: 9.81,
        clepsydra_area: 0.1,
        outlet_area: 0.0001,
        initial_clepsydra_level: 2.0
    };
    
    const testCases = [
        { backlash: 0, desc: '0° (0mm)' },
        { backlash: 0.5, desc: '0.5° (8.7mm)' },
        { backlash: 1.0, desc: '1.0° (17.4mm)' },
        { backlash: 1.5, desc: '1.5° (26.2mm)' },
        { backlash: 2.0, desc: '2.0° (34.9mm)' }
    ];
    
    const results = [];
    const assertions = [];
    
    for (const tc of testCases) {
        const params = { ...baseParams, backlash: tc.backlash };
        const physics = await postRequest('/api/simulate', {
            params: params,
            water_level: 1.0,
            elapsed_time: 10,
            clepsydra_water_level: 2.0,
            vessel_water_levels: new Array(params.vessel_count).fill(0)
        });
        
        const dailyError = physics.timing_error_ms * 86400000 / (physics.tick_interval_ms * 1000);
        
        results.push({
            backlashDeg: tc.backlash,
            backlashMm: (tc.backlash * Math.PI / 180 * params.wheel_radius * 1000).toFixed(1),
            tickInterval: physics.tick_interval_ms,
            backlashError: physics.backlash_error_ms,
            totalError: physics.timing_error_ms,
            dailyError: dailyError
        });
        
        console.log(`  间隙=${tc.desc}: tick=${formatNumber(physics.tick_interval_ms)}ms, ` +
                    `回差误差=${formatNumber(physics.backlash_error_ms)}ms, ` +
                    `日误差=${formatNumber(dailyError)}s/day`);
    }
    
    console.log('');
    console.log('--- 断言验证 ---');
    
    assertions.push(assert(
        results[0].backlashError === 0,
        `间隙0°时回差误差应为0，实际: ${formatNumber(results[0].backlashError)}ms`
    ));
    
    for (let i = 1; i < results.length; i++) {
        assertions.push(assert(
            results[i].backlashError > results[i-1].backlashError,
            `间隙从${results[i-1].backlashDeg}°增加到${results[i].backlashDeg}°时，` +
            `回差误差应从${formatNumber(results[i-1].backlashError)}ms增加到${formatNumber(results[i].backlashError)}ms`
        ));
    }
    
    for (let i = 1; i < results.length; i++) {
        assertions.push(assert(
            results[i].dailyError > results[i-1].dailyError,
            `间隙从${results[i-1].backlashDeg}°增加到${results[i].backlashDeg}°时，` +
            `日误差应从${formatNumber(results[i-1].dailyError)}s/day增加到${formatNumber(results[i].dailyError)}s/day`
        ));
    }
    
    const expectedRatio = results[4].backlashError / Math.max(results[2].backlashError, 0.001);
    assertions.push(assert(
        Math.abs(expectedRatio - 2.0) < 0.1,
        `2.0°间隙的回差误差应约为1.0°的2倍，实际比率: ${formatNumber(expectedRatio)}`
    ));
    
    const passed = assertions.filter(a => a.pass).length;
    const failed = assertions.filter(a => !a.pass).length;
    
    console.log(`通过: ${passed}/${assertions.length}, 失败: ${failed}/${assertions.length}`);
    
    if (failed > 0) {
        console.log('');
        console.log('❌ 失败用例明细:');
        assertions.filter(a => !a.pass).forEach((a, i) => {
            console.log(`  ${i+1}. ${a.message}`);
        });
    } else {
        console.log('');
        console.log('✅ 所有断言通过');
    }
    
    console.log('');
    return { passed, failed, assertions, results };
}

async function test2_water_head_speed() {
    console.log('='.repeat(70));
    console.log('测试2: 漏壶水位下降过程中枢轮转速是否变慢');
    console.log('='.repeat(70));
    console.log('说明: 根据托里拆利定律，流速v=√(2gh)，流量随水位下降而减小');
    console.log('');
    
    const params = {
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
    };
    
    const waterLevels = [2.0, 1.8, 1.5, 1.2, 1.0, 0.7, 0.5, 0.3, 0.1];
    const results = [];
    const assertions = [];
    
    for (const level of waterLevels) {
        const physics = await postRequest('/api/simulate', {
            params: params,
            water_level: 1.0,
            elapsed_time: 10,
            clepsydra_water_level: level,
            vessel_water_levels: new Array(params.vessel_count).fill(0)
        });
        
        results.push({
            waterLevel: level,
            actualFlow: physics.actual_flow_rate,
            wheelSpeed: physics.wheel_speed_rpm,
            hydraulicError: physics.hydraulic_error_ms
        });
        
        console.log(`  水位=${level.toFixed(1)}m: 流量=${formatNumber(physics.actual_flow_rate, 6)}m³/s, ` +
                    `转速=${formatNumber(physics.wheel_speed_rpm, 3)}RPM, ` +
                    `水力误差=${formatNumber(physics.hydraulic_error_ms)}ms`);
    }
    
    console.log('');
    console.log('--- 断言验证 ---');
    
    assertions.push(assert(
        results[0].actualFlow > 0,
        `满水位(2.0m)流量应大于0，实际: ${formatNumber(results[0].actualFlow, 6)}m³/s`
    ));
    
    assertions.push(assert(
        results[results.length-1].actualFlow < results[0].actualFlow,
        `低水位(0.1m)流量应小于满水位流量，` +
        `实际: ${formatNumber(results[results.length-1].actualFlow, 6)} vs ${formatNumber(results[0].actualFlow, 6)}m³/s`
    ));
    
    for (let i = 1; i < results.length; i++) {
        assertions.push(assert(
            results[i].actualFlow < results[i-1].actualFlow,
            `水位从${results[i-1].waterLevel}m降到${results[i].waterLevel}m时，` +
            `流量应从${formatNumber(results[i-1].actualFlow, 6)}减少到${formatNumber(results[i].actualFlow, 6)}m³/s`
        ));
    }
    
    for (let i = 1; i < results.length; i++) {
        assertions.push(assert(
            results[i].wheelSpeed < results[i-1].wheelSpeed,
            `水位从${results[i-1].waterLevel}m降到${results[i].waterLevel}m时，` +
            `转速应从${formatNumber(results[i-1].wheelSpeed, 3)}降到${formatNumber(results[i].wheelSpeed, 3)}RPM`
        ));
    }
    
    const idealVelocity = Math.sqrt(2 * params.gravity * params.initial_clepsydra_level);
    const idealFlow = params.outlet_area * idealVelocity;
    assertions.push(assert(
        Math.abs(results[0].actualFlow - idealFlow) < 0.00001,
        `满水位流量应符合托里拆利定律，理论值: ${formatNumber(idealFlow, 6)}, ` +
        `实际值: ${formatNumber(results[0].actualFlow, 6)}`
    ));
    
    const velocityRatio = Math.sqrt(results[0].waterLevel / results[4].waterLevel);
    const actualRatio = results[0].actualFlow / results[4].actualFlow;
    assertions.push(assert(
        Math.abs(velocityRatio - actualRatio) < 0.1,
        `流量比应等于水位比的平方根，2.0m/1.0m理论比值: ${formatNumber(velocityRatio)}, ` +
        `实际比值: ${formatNumber(actualRatio)}`
    ));
    
    const passed = assertions.filter(a => a.pass).length;
    const failed = assertions.filter(a => !a.pass).length;
    
    console.log(`通过: ${passed}/${assertions.length}, 失败: ${failed}/${assertions.length}`);
    
    if (failed > 0) {
        console.log('');
        console.log('❌ 失败用例明细:');
        assertions.filter(a => !a.pass).forEach((a, i) => {
            console.log(`  ${i+1}. ${a.message}`);
        });
    } else {
        console.log('');
        console.log('✅ 所有断言通过');
    }
    
    console.log('');
    return { passed, failed, assertions, results };
}

async function test3_vessel_water_levels() {
    console.log('='.repeat(70));
    console.log('测试3: 后端计时数据是否已增加水位序列数值');
    console.log('='.repeat(70));
    console.log('说明: 验证snapshot中vessel_water_levels字段存在且包含有效数据');
    console.log('');
    
    const params = {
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
    };
    
    const testWaterVolumes = [0.3, 0.8, 1.5, 3.0, 5.0, 10.0];
    const results = [];
    const assertions = [];
    
    for (const waterVolume of testWaterVolumes) {
        const physics = await postRequest('/api/simulate', {
            params: params,
            water_level: waterVolume,
            elapsed_time: 10,
            clepsydra_water_level: 2.0,
            vessel_water_levels: new Array(params.vessel_count).fill(0)
        });
        
        let vesselLevels = null;
        let parseSuccess = false;
        try {
            vesselLevels = JSON.parse(physics.vessel_water_levels);
            parseSuccess = true;
        } catch (e) {
            parseSuccess = false;
        }
        
        const filledVessels = Math.floor(waterVolume / params.vessel_capacity);
        const currentVesselIndex = filledVessels % params.vessel_count;
        const currentVesselFill = waterVolume % params.vessel_capacity;
        
        results.push({
            waterVolume,
            vesselLevels,
            parseSuccess,
            filledVessels,
            currentVesselIndex,
            currentVesselFill,
            physics
        });
        
        console.log(`  总水量=${waterVolume.toFixed(1)}m³: ` +
                    `已装${filledVessels}壶, ` +
                    `当前壶#${currentVesselIndex}, ` +
                    `装水量=${currentVesselFill.toFixed(2)}m³`);
        
        if (parseSuccess && vesselLevels) {
            console.log(`    壶数据长度=${vesselLevels.length}, ` +
                        `当前壶水位=${vesselLevels[currentVesselIndex]?.toFixed(3) || 'N/A'}, ` +
                        `相邻壶#${currentVesselIndex-1}=${vesselLevels[currentVesselIndex-1]?.toFixed(3) || 'N/A'}`);
        }
    }
    
    console.log('');
    console.log('--- 断言验证 ---');
    
    assertions.push(assert(
        results[0].parseSuccess,
        `vessel_water_levels字段应可解析为JSON，实际: ${results[0].physics.vessel_water_levels?.substring(0, 50)}`
    ));
    
    for (const r of results) {
        assertions.push(assert(
            r.vesselLevels && r.vesselLevels.length === params.vessel_count,
            `总水量=${r.waterVolume}m³时，壶数据长度应为${params.vessel_count}，` +
            `实际: ${r.vesselLevels?.length || 'null'}`
        ));
    }
    
    for (const r of results) {
        if (r.vesselLevels) {
            const currentLevel = r.vesselLevels[r.currentVesselIndex];
            assertions.push(assert(
                Math.abs(currentLevel - r.currentVesselFill) < 0.01,
                `总水量=${r.waterVolume}m³时，当前壶#${r.currentVesselIndex}水位应为${r.currentVesselFill.toFixed(3)}，` +
                `实际: ${currentLevel?.toFixed(3) || 'null'}`
            ));
        }
    }
    
    for (const r of results) {
        if (r.vesselLevels) {
            for (let i = 0; i < r.vesselLevels.length; i++) {
                assertions.push(assert(
                    r.vesselLevels[i] >= 0 && r.vesselLevels[i] <= params.vessel_capacity,
                    `总水量=${r.waterVolume}m³时，壶#${i}水位${r.vesselLevels[i].toFixed(3)}应在[0, ${params.vessel_capacity}]范围内`
                ));
            }
        }
    }
    
    const r1 = results[0];
    const r5 = results[4];
    if (r1.vesselLevels && r5.vesselLevels) {
        const sum1 = r1.vesselLevels.reduce((a, b) => a + b, 0);
        const sum5 = r5.vesselLevels.reduce((a, b) => a + b, 0);
        assertions.push(assert(
            sum5 > sum1,
            `总水量增加时，所有壶水位总和应增加，${r5.waterVolume}m³总和=${sum5.toFixed(3)} > ${r1.waterVolume}m³总和=${sum1.toFixed(3)}`
        ));
    }
    
    try {
        const savedParam = await postRequest('/api/params', {
            name: '测试参数',
            ...params
        });
        assertions.push(assert(
            savedParam && savedParam.id > 0,
            `参数保存API应返回有效ID，实际返回: ${JSON.stringify(savedParam).substring(0, 100)}`
        ));
        
        const snapshot = {
            param_id: savedParam.id,
            flow_rate: params.flow_rate,
            fork_angle: params.fork_angle,
            wheel_speed_rpm: 0.44,
            tick_interval_ms: 3762,
            timing_error_ms: 100,
            water_level: 2.5,
            torque: 50,
            is_locked: 0,
            elapsed_sim_time: 60,
            clepsydra_water_level: 1.8,
            actual_flow_rate: 0.0006,
            backlash_error_ms: 11.28,
            hydraulic_error_ms: 12.3,
            vessel_water_levels: new Array(params.vessel_count).fill(0.5)
        };
        
        const saved = await postRequest('/api/snapshots', snapshot);
        assertions.push(assert(
            saved && saved.id > 0,
            `快照保存API应返回有效ID，实际返回: ${JSON.stringify(saved).substring(0, 100)}`
        ));
    } catch (e) {
        assertions.push(assert(
            false,
            `API调用失败: ${e.message}`
        ));
    }
    
    const passed = assertions.filter(a => a.pass).length;
    const failed = assertions.filter(a => !a.pass).length;
    
    console.log(`通过: ${passed}/${assertions.length}, 失败: ${failed}/${assertions.length}`);
    
    if (failed > 0) {
        console.log('');
        console.log('❌ 失败用例明细:');
        assertions.filter(a => !a.pass).forEach((a, i) => {
            console.log(`  ${i+1}. ${a.message}`);
        });
    } else {
        console.log('');
        console.log('✅ 所有断言通过');
    }
    
    console.log('');
    return { passed, failed, assertions, results };
}

async function main() {
    console.log('');
    console.log('╔══════════════════════════════════════════════════════════════════╗');
    console.log('║         古代水运仪象台擒纵模拟 - 详细测试验证报告                 ║');
    console.log('╚══════════════════════════════════════════════════════════════════╝');
    console.log('');
    
    const testResults = [];
    
    testResults.push(await test1_backlash_error());
    testResults.push(await test2_water_head_speed());
    testResults.push(await test3_vessel_water_levels());
    
    console.log('='.repeat(70));
    console.log('测试总结');
    console.log('='.repeat(70));
    
    const totalPassed = testResults.reduce((sum, r) => sum + r.passed, 0);
    const totalFailed = testResults.reduce((sum, r) => sum + r.failed, 0);
    const total = totalPassed + totalFailed;
    
    const testNames = ['测试1: 间隙-回差模型', '测试2: 变水头模型', '测试3: 各壶水位数据'];
    
    testResults.forEach((r, i) => {
        const status = r.failed === 0 ? '✅ 通过' : '❌ 失败';
        console.log(`  ${testNames[i]}: ${status} (${r.passed}/${r.passed + r.failed})`);
    });
    
    console.log('');
    console.log(`总计: ${totalPassed}/${total} 断言通过, ${totalFailed} 失败`);
    
    if (totalFailed === 0) {
        console.log('');
        console.log('🎉 所有测试通过！Bug修复验证完成。');
    } else {
        console.log('');
        console.log(`⚠️  有 ${totalFailed} 个断言失败，请检查上方失败用例明细。`);
    }
    
    console.log('');
}

main().catch(console.error);
