const canvas = document.getElementById('simulationCanvas');
const ctx = canvas.getContext('2d');
const chartCanvas = document.getElementById('errorChartCanvas');
const chartCtx = chartCanvas.getContext('2d');

const state = {
    isRunning: false,
    isPaused: false,
    wheelAngle: 0,
    waterLevel: 0,
    elapsedSimTime: 0,
    lastTickTime: 0,
    tickCount: 0,
    isLocked: false,
    escapementPhase: 0,
    currentVesselFill: 0,
    forkAnimation: 0,
    wheelRotationSpeed: 0,
    physics: null,
    paramId: null,
    clepsydraWaterLevel: 2.0,
    vesselWaterLevels: [],
    cumulativeBacklashError: 0,
    cumulativeHydraulicError: 0,
    errorHistory: {
        total: [],
        backlash: [],
        hydraulic: []
    },
    maxHistoryPoints: 100,
    ancientTimers: [],
    selectedTimer: null
};

const params = {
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
};

function calculatePhysics(localParams, waterLevel, clepsydraWaterLevel, vesselWaterLevels) {
    const { flow_rate, fork_angle, wheel_radius, vessel_count, vessel_capacity, water_density, gravity, backlash, clepsydra_area, outlet_area, initial_clepsydra_level } = localParams;
    
    const currentVesselFill = waterLevel % vessel_capacity;
    const filledVessels = Math.floor(waterLevel / vessel_capacity);
    
    if (!vesselWaterLevels || vesselWaterLevels.length !== vessel_count) {
        vesselWaterLevels = new Array(vessel_count).fill(0);
    }
    
    const currentVesselIndex = filledVessels % vessel_count;
    vesselWaterLevels[currentVesselIndex] = currentVesselFill;
    for (let i = 0; i < vessel_count; i++) {
        if (i !== currentVesselIndex) {
            const vesselFilledOrder = (i - filledVessels + vessel_count) % vessel_count;
            if (vesselFilledOrder < filledVessels % vessel_count || filledVessels >= vessel_count) {
                vesselWaterLevels[i] = vessel_capacity;
            } else {
                vesselWaterLevels[i] = 0;
            }
        }
    }
    
    let actualFlowRate = flow_rate;
    let hydraulicError = 0;
    let newClepsydraLevel = clepsydraWaterLevel;
    
    if (clepsydraWaterLevel > 0) {
        const velocity = Math.sqrt(2 * gravity * clepsydraWaterLevel);
        actualFlowRate = outlet_area * velocity;
        
        const idealVelocity = Math.sqrt(2 * gravity * initial_clepsydra_level);
        const idealFlow = outlet_area * idealVelocity;
        hydraulicError = Math.abs(actualFlowRate - idealFlow) / idealFlow * 1000;
        
        const outflowVolume = actualFlowRate * 0.016;
        newClepsydraLevel = Math.max(0, clepsydraWaterLevel - outflowVolume / clepsydra_area);
    }
    
    const torque = actualFlowRate * water_density * gravity * wheel_radius * Math.sin(fork_angle * Math.PI / 180);
    
    const momentOfInertia = 0.5 * water_density * vessel_capacity * vessel_count * wheel_radius * wheel_radius;
    const angularAcceleration = torque / momentOfInertia;
    
    const idealTickInterval = 60000 / (vessel_count * 10);
    const forkEfficiency = Math.sin(fork_angle * Math.PI / 180);
    const flowEfficiency = Math.min(actualFlowRate / 0.01, 1.0);
    let actualTickInterval = idealTickInterval / (forkEfficiency * flowEfficiency);
    
    const backlashAngle = backlash * Math.PI / 180;
    const backlashTime = (backlashAngle / (2 * Math.PI / vessel_count)) * idealTickInterval;
    const backlashError = backlashTime * (1 + Math.sin(fork_angle * Math.PI / 180) * 0.5);
    
    actualTickInterval += backlashError;
    
    const totalTimingError = actualTickInterval - idealTickInterval;
    
    const wheelSpeedRpm = (60000 / actualTickInterval) / vessel_count;
    
    const isLocked = fork_angle < 5 || fork_angle > 85 || actualFlowRate < 0.001;
    
    return {
        wheel_speed_rpm: wheelSpeedRpm,
        tick_interval_ms: actualTickInterval,
        timing_error_ms: totalTimingError,
        torque: torque,
        is_locked: isLocked ? 1 : 0,
        clepsydra_water_level: newClepsydraLevel,
        actual_flow_rate: actualFlowRate,
        backlash_error_ms: backlashError,
        hydraulic_error_ms: hydraulicError,
        vessel_water_levels: vesselWaterLevels
    };
}

function drawPlatform() {
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(50, 600, 800, 50);
    
    ctx.strokeStyle = '#3e2723';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
        ctx.beginPath();
        ctx.moveTo(50 + i * 80, 600);
        ctx.lineTo(50 + i * 80, 650);
        ctx.stroke();
    }
    
    ctx.fillStyle = '#4e342e';
    ctx.fillRect(100, 550, 80, 50);
    ctx.fillRect(720, 550, 80, 50);
    
    ctx.fillStyle = '#d4af37';
    ctx.font = 'bold 16px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText('⚙ 仪象台底座', 450, 640);
}

function drawTower() {
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(350, 150, 200, 400);
    
    ctx.strokeStyle = '#4e342e';
    ctx.lineWidth = 3;
    ctx.strokeRect(350, 150, 200, 400);
    
    ctx.fillStyle = '#5d4037';
    ctx.beginPath();
    ctx.moveTo(330, 150);
    ctx.lineTo(450, 50);
    ctx.lineTo(570, 150);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    
    ctx.fillStyle = '#8d6e63';
    for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(350 + i * 40, 150);
        ctx.lineTo(450, 70 + i * 16);
        ctx.lineTo(390 + i * 40, 150);
        ctx.closePath();
        ctx.fill();
    }
    
    ctx.fillStyle = '#d4af37';
    ctx.font = 'bold 24px serif';
    ctx.textAlign = 'center';
    ctx.fillText('水运仪象台', 450, 110);
    
    ctx.fillStyle = '#2196F3';
    ctx.fillRect(420, 180, 60, 40);
    ctx.strokeStyle = '#1565C0';
    ctx.lineWidth = 2;
    ctx.strokeRect(420, 180, 60, 40);
    
    ctx.fillStyle = '#fff';
    ctx.font = '12px serif';
    ctx.fillText('浑仪', 450, 205);
}

function drawWaterClock() {
    const baseX = 150;
    const baseY = 200;
    
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(baseX - 60, baseY + 200, 120, 20);
    
    const waterLevelRatio = state.clepsydraWaterLevel / params.initial_clepsydra_level;
    
    for (let i = 0; i < 3; i++) {
        const potY = baseY + i * 60;
        const potWidth = 100 - i * 10;
        const potHeight = 40;
        const potX = baseX - potWidth / 2;
        
        ctx.fillStyle = '#5d4037';
        ctx.beginPath();
        ctx.moveTo(potX, potY);
        ctx.lineTo(potX + potWidth, potY);
        ctx.lineTo(potX + potWidth - 10, potY + potHeight);
        ctx.lineTo(potX + 10, potY + potHeight);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#3e2723';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        let waterHeight;
        if (i === 0) {
            waterHeight = (potHeight - 5) * Math.max(0.1, waterLevelRatio);
        } else {
            waterHeight = (potHeight - 5) * (1 - i * 0.15) * Math.max(0.3, waterLevelRatio);
        }
        
        const waterAlpha = 0.5 + waterLevelRatio * 0.5;
        ctx.fillStyle = `rgba(79, 195, 247, ${waterAlpha})`;
        ctx.beginPath();
        ctx.moveTo(potX + 5, potY + 5);
        ctx.lineTo(potX + potWidth - 5, potY + 5);
        ctx.lineTo(potX + potWidth - 12, potY + 5 + waterHeight);
        ctx.lineTo(potX + 12, potY + 5 + waterHeight);
        ctx.closePath();
        ctx.fill();
        
        if (i < 2 && waterLevelRatio > 0.1) {
            const flowIntensity = Math.min(waterLevelRatio, 1.0);
            ctx.fillStyle = `rgba(41, 182, 246, ${flowIntensity})`;
            ctx.beginPath();
            ctx.ellipse(baseX, potY + potHeight + 20, 3 * flowIntensity, 15 * flowIntensity, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    
    ctx.fillStyle = '#d4af37';
    ctx.font = 'bold 14px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText('漏壶', baseX, baseY + 240);
    
    ctx.fillStyle = '#fff';
    ctx.font = '11px Courier New';
    ctx.fillText(`水位: ${state.clepsydraWaterLevel.toFixed(2)}m`, baseX, baseY + 260);
    
    if (state.physics && state.physics.actual_flow_rate) {
        ctx.fillText(`实际流量: ${state.physics.actual_flow_rate.toFixed(6)}`, baseX, baseY + 275);
    }
    
    if (waterLevelRatio > 0.1) {
        ctx.fillStyle = '#4fc3f7';
        ctx.beginPath();
        ctx.ellipse(baseX, baseY + 290, 8, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.strokeStyle = '#29b6f6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(baseX, baseY + 290);
        ctx.quadraticCurveTo(baseX + 100, baseY + 340, 350, baseY + 290);
        ctx.stroke();
    }
    
    ctx.fillStyle = waterLevelRatio < 0.2 ? '#f44336' : '#4CAF50';
    ctx.fillRect(baseX - 50, baseY + 310, 100 * waterLevelRatio, 8);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1;
    ctx.strokeRect(baseX - 50, baseY + 310, 100, 8);
    ctx.fillStyle = '#fff';
    ctx.font = '10px Courier New';
    ctx.fillText('水位计', baseX, baseY + 335);
}

function drawPivotWheel(angle) {
    const centerX = 650;
    const centerY = 400;
    const wheelRadius = 150;
    
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(angle);
    
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath();
    ctx.arc(0, 0, wheelRadius, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 4;
    ctx.stroke();
    
    ctx.fillStyle = '#3e2723';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    
    const vesselCount = params.vessel_count;
    const angleStep = (Math.PI * 2) / vesselCount;
    
    for (let i = 0; i < vesselCount; i++) {
        const vesselAngle = i * angleStep;
        const innerR = wheelRadius - 30;
        const outerR = wheelRadius;
        
        const x1 = Math.cos(vesselAngle - angleStep / 2) * innerR;
        const y1 = Math.sin(vesselAngle - angleStep / 2) * innerR;
        const x2 = Math.cos(vesselAngle + angleStep / 2) * innerR;
        const y2 = Math.sin(vesselAngle + angleStep / 2) * innerR;
        const x3 = Math.cos(vesselAngle + angleStep / 2.5) * outerR;
        const y3 = Math.sin(vesselAngle + angleStep / 2.5) * outerR;
        const x4 = Math.cos(vesselAngle - angleStep / 2.5) * outerR;
        const y4 = Math.sin(vesselAngle - angleStep / 2.5) * outerR;
        
        ctx.fillStyle = '#6d4c41';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.lineTo(x4, y4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#4e342e';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        const currentFill = (i === Math.floor(state.waterLevel / params.vessel_capacity) % vesselCount) 
            ? (state.waterLevel % params.vessel_capacity) / params.vessel_capacity 
            : (i < Math.floor(state.waterLevel / params.vessel_capacity) % vesselCount ? 1 : 0);
        
        if (currentFill > 0) {
            const fillR = innerR + (outerR - innerR - 5) * currentFill;
            const wx1 = Math.cos(vesselAngle - angleStep / 3) * (innerR + 5);
            const wy1 = Math.sin(vesselAngle - angleStep / 3) * (innerR + 5);
            const wx2 = Math.cos(vesselAngle + angleStep / 3) * (innerR + 5);
            const wy2 = Math.sin(vesselAngle + angleStep / 3) * (innerR + 5);
            const wx3 = Math.cos(vesselAngle + angleStep / 3) * fillR;
            const wy3 = Math.sin(vesselAngle + angleStep / 3) * fillR;
            const wx4 = Math.cos(vesselAngle - angleStep / 3) * fillR;
            const wy4 = Math.sin(vesselAngle - angleStep / 3) * fillR;
            
            ctx.fillStyle = `rgba(79, 195, 247, ${0.7 + currentFill * 0.3})`;
            ctx.beginPath();
            ctx.moveTo(wx1, wy1);
            ctx.lineTo(wx2, wy2);
            ctx.lineTo(wx3, wy3);
            ctx.lineTo(wx4, wy4);
            ctx.closePath();
            ctx.fill();
        }
        
        const toothAngle = vesselAngle;
        const toothInnerR = wheelRadius + 5;
        const toothOuterR = wheelRadius + 25;
        
        ctx.fillStyle = '#5d4037';
        ctx.beginPath();
        ctx.moveTo(Math.cos(toothAngle - 0.1) * toothInnerR, Math.sin(toothAngle - 0.1) * toothInnerR);
        ctx.lineTo(Math.cos(toothAngle + 0.1) * toothInnerR, Math.sin(toothAngle + 0.1) * toothInnerR);
        ctx.lineTo(Math.cos(toothAngle) * toothOuterR, Math.sin(toothAngle) * toothOuterR);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }
    
    ctx.restore();
    
    ctx.fillStyle = '#d4af37';
    ctx.font = 'bold 14px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText('枢轮', centerX, centerY + wheelRadius + 50);
    
    ctx.fillStyle = '#fff';
    ctx.font = '12px Courier New';
    ctx.fillText(`角度: ${(angle * 180 / Math.PI).toFixed(1)}°`, centerX, centerY + wheelRadius + 70);
}

function drawEscapement() {
    const forkX = 500;
    const forkY = 400;
    const forkLength = 80;
    const forkAngleRad = (params.fork_angle + state.forkAnimation * 10) * Math.PI / 180;
    
    ctx.save();
    ctx.translate(forkX, forkY);
    
    ctx.fillStyle = '#5d4037';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.save();
    ctx.rotate(forkAngleRad - Math.PI / 2);
    
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(-8, -forkLength / 2, 16, forkLength);
    
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.moveTo(-20, -forkLength / 2);
    ctx.lineTo(20, -forkLength / 2);
    ctx.lineTo(15, -forkLength / 2 - 20);
    ctx.lineTo(-15, -forkLength / 2 - 20);
    ctx.closePath();
    ctx.fill();
    
    ctx.beginPath();
    ctx.moveTo(-20, forkLength / 2);
    ctx.lineTo(20, forkLength / 2);
    ctx.lineTo(15, forkLength / 2 + 20);
    ctx.lineTo(-15, forkLength / 2 + 20);
    ctx.closePath();
    ctx.fill();
    
    ctx.restore();
    ctx.restore();
    
    ctx.strokeStyle = state.isLocked ? '#f44336' : '#4CAF50';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(forkX, forkY);
    const lineEndX = forkX + Math.cos(forkAngleRad - Math.PI / 2) * 100;
    const lineEndY = forkY + Math.sin(forkAngleRad - Math.PI / 2) * 100;
    ctx.lineTo(lineEndX, lineEndY);
    ctx.stroke();
    ctx.setLineDash([]);
    
    ctx.fillStyle = '#d4af37';
    ctx.font = 'bold 14px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText('擒纵叉', forkX, forkY + 100);
    
    ctx.fillStyle = '#fff';
    ctx.font = '12px Courier New';
    ctx.fillText(`角度: ${params.fork_angle.toFixed(1)}°`, forkX, forkY + 120);
}

function drawWaterFlow() {
    const flowRate = params.flow_rate;
    const flowIntensity = Math.min(flowRate / 0.02, 1.0);
    
    for (let i = 0; i < 10; i++) {
        const x = 380 + Math.random() * 40;
        const y = 450 + (state.elapsedSimTime * 100 + i * 30) % 150;
        const size = 2 + flowIntensity * 4;
        
        ctx.fillStyle = `rgba(79, 195, 247, ${0.3 + flowIntensity * 0.5})`;
        ctx.beginPath();
        ctx.ellipse(x, y, size, size * 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    
    ctx.fillStyle = '#4fc3f7';
    ctx.font = '12px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText(`流量: ${flowRate.toFixed(4)} m³/s`, 400, 620);
}

function drawTickIndicator() {
    const x = 750;
    const y = 100;
    
    ctx.fillStyle = state.escapementPhase > 0 ? '#4CAF50' : '#333';
    ctx.beginPath();
    ctx.arc(x, y, 25, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 3;
    ctx.stroke();
    
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText('⚡', x, y + 6);
    
    ctx.fillStyle = '#d4af37';
    ctx.font = '12px Microsoft YaHei';
    ctx.fillText('TICK', x, y + 45);
    
    ctx.fillStyle = '#fff';
    ctx.font = '14px Courier New';
    ctx.fillText(`计数: ${state.tickCount}`, x, y + 65);
}

function drawInfoPanel() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(20, 20, 200, 130);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 200, 130);
    
    ctx.fillStyle = '#d4af37';
    ctx.font = 'bold 14px Microsoft YaHei';
    ctx.textAlign = 'left';
    ctx.fillText('📊 实时状态', 30, 45);
    
    ctx.fillStyle = '#fff';
    ctx.font = '12px Courier New';
    ctx.fillText(`转速: ${state.physics ? state.physics.wheel_speed_rpm.toFixed(2) : '0.00'} RPM`, 30, 70);
    ctx.fillText(`力矩: ${state.physics ? state.physics.torque.toFixed(1) : '0.0'} N·m`, 30, 90);
    ctx.fillText(`水位: ${state.waterLevel.toFixed(2)} m³`, 30, 110);
    ctx.fillText(`状态: ${state.isLocked ? '🔒 锁定' : (state.isRunning ? '▶ 运行' : '⏸ 暂停')}`, 30, 130);
}

function drawErrorChart() {
    const w = chartCanvas.width;
    const h = chartCanvas.height;
    const padding = { top: 20, right: 20, bottom: 30, left: 60 };
    const chartW = w - padding.left - padding.right;
    const chartH = h - padding.top - padding.bottom;
    
    chartCtx.clearRect(0, 0, w, h);
    
    chartCtx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    chartCtx.fillRect(padding.left, padding.top, chartW, chartH);
    
    chartCtx.strokeStyle = 'rgba(212, 175, 55, 0.2)';
    chartCtx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
        const y = padding.top + (chartH / 5) * i;
        chartCtx.beginPath();
        chartCtx.moveTo(padding.left, y);
        chartCtx.lineTo(w - padding.right, y);
        chartCtx.stroke();
    }
    
    const maxPoints = state.maxHistoryPoints;
    const totalData = state.errorHistory.total;
    const backlashData = state.errorHistory.backlash;
    const hydraulicData = state.errorHistory.hydraulic;
    
    if (totalData.length === 0) {
        chartCtx.fillStyle = '#888';
        chartCtx.font = '14px Microsoft YaHei';
        chartCtx.textAlign = 'center';
        chartCtx.fillText('启动模拟后开始记录误差数据', w / 2, h / 2);
        return;
    }
    
    const allValues = [...totalData, ...backlashData, ...hydraulicData];
    const maxVal = Math.max(...allValues) * 1.1;
    const minVal = 0;
    const valRange = maxVal - minVal || 1;
    
    function drawLine(data, color, lineWidth = 2) {
        if (data.length < 2) return;
        
        chartCtx.strokeStyle = color;
        chartCtx.lineWidth = lineWidth;
        chartCtx.beginPath();
        
        for (let i = 0; i < data.length; i++) {
            const x = padding.left + (i / (maxPoints - 1)) * chartW;
            const y = padding.top + chartH - ((data[i] - minVal) / valRange) * chartH;
            
            if (i === 0) {
                chartCtx.moveTo(x, y);
            } else {
                chartCtx.lineTo(x, y);
            }
        }
        chartCtx.stroke();
    }
    
    drawLine(hydraulicData, '#2196F3', 1.5);
    drawLine(backlashData, '#FF9800', 1.5);
    drawLine(totalData, '#4CAF50', 2.5);
    
    chartCtx.fillStyle = '#d4af37';
    chartCtx.font = '11px Courier New';
    chartCtx.textAlign = 'right';
    for (let i = 0; i <= 5; i++) {
        const val = minVal + (valRange / 5) * i;
        const y = padding.top + chartH - (val - minVal) / valRange * chartH;
        chartCtx.fillText(`${(val / 1000).toFixed(1)}s`, padding.left - 8, y + 4);
    }
    
    chartCtx.fillStyle = '#888';
    chartCtx.font = '10px Microsoft YaHei';
    chartCtx.textAlign = 'center';
    chartCtx.fillText('时间 →', w / 2, h - 8);
    
    if (totalData.length > 0) {
        const currentTotal = totalData[totalData.length - 1];
        const currentBacklash = backlashData[backlashData.length - 1] || 0;
        const currentHydraulic = hydraulicData[hydraulicData.length - 1] || 0;
        
        chartCtx.fillStyle = '#fff';
        chartCtx.font = '10px Microsoft YaHei';
        chartCtx.textAlign = 'left';
        chartCtx.fillText(`当前: ${(currentTotal / 1000).toFixed(2)}s`, w - padding.right - 120, padding.top + 15);
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    drawPlatform();
    drawTower();
    drawWaterClock();
    drawPivotWheel(state.wheelAngle);
    drawEscapement();
    drawWaterFlow();
    drawTickIndicator();
    drawInfoPanel();
    drawErrorChart();
}

function updatePhysics(deltaTime) {
    if (!state.isRunning || state.isPaused || state.isLocked) {
        return;
    }
    
    state.physics = calculatePhysics(params, state.waterLevel, state.clepsydraWaterLevel, state.vesselWaterLevels);
    
    state.waterLevel += state.physics.actual_flow_rate * deltaTime;
    state.elapsedSimTime += deltaTime;
    state.clepsydraWaterLevel = state.physics.clepsydra_water_level;
    state.vesselWaterLevels = state.physics.vessel_water_levels;
    state.cumulativeBacklashError += state.physics.backlash_error_ms * deltaTime;
    state.cumulativeHydraulicError += state.physics.hydraulic_error_ms * deltaTime;
    
    if (state.errorHistory.total.length === 0 || state.elapsedSimTime % 0.5 < deltaTime) {
        const dailyError = state.physics.timing_error_ms * 86.4;
        state.errorHistory.total.push(dailyError);
        state.errorHistory.backlash.push(state.physics.backlash_error_ms * 86.4);
        state.errorHistory.hydraulic.push(state.physics.hydraulic_error_ms * 86.4);
        
        if (state.errorHistory.total.length > state.maxHistoryPoints) {
            state.errorHistory.total.shift();
            state.errorHistory.backlash.shift();
            state.errorHistory.hydraulic.shift();
        }
    }
    
    state.isLocked = state.physics.is_locked === 1;
    
    if (state.isLocked) {
        state.isRunning = false;
        updateStatusDisplay();
        return;
    }
    
    const tickInterval = state.physics.tick_interval_ms / 1000;
    state.wheelRotationSpeed = (Math.PI * 2 / params.vessel_count) / tickInterval;
    
    if (state.escapementPhase === 0 && state.waterLevel >= (state.tickCount + 1) * params.vessel_capacity) {
        state.escapementPhase = 1;
        state.lastTickTime = state.elapsedSimTime;
        state.forkAnimation = 1;
    }
    
    if (state.escapementPhase === 1) {
        state.forkAnimation = Math.max(0, state.forkAnimation - deltaTime * 5);
        state.wheelAngle += state.wheelRotationSpeed * deltaTime * 2;
        
        if (state.forkAnimation <= 0) {
            state.escapementPhase = 0;
            state.tickCount++;
            
            const idealAngle = state.tickCount * (Math.PI * 2 / params.vessel_count);
            const backlashOffset = (params.backlash * Math.PI / 180) * (Math.random() - 0.5) * 2;
            state.wheelAngle = idealAngle + backlashOffset;
        }
    } else {
        state.forkAnimation = Math.max(0, state.forkAnimation - deltaTime * 3);
    }
    
    updateDataDisplay();
}

function updateDataDisplay() {
    if (!state.physics) return;
    
    document.getElementById('wheelSpeed').textContent = state.physics.wheel_speed_rpm.toFixed(2);
    document.getElementById('tickInterval').textContent = state.physics.tick_interval_ms.toFixed(2);
    document.getElementById('timingError').textContent = state.physics.timing_error_ms.toFixed(2);
    document.getElementById('torque').textContent = state.physics.torque.toFixed(2);
    document.getElementById('waterLevel').textContent = state.waterLevel.toFixed(2);
    document.getElementById('simTime').textContent = state.elapsedSimTime.toFixed(2);
    document.getElementById('clepsydraLevel').textContent = state.clepsydraWaterLevel.toFixed(3);
    document.getElementById('actualFlowRate').textContent = state.physics.actual_flow_rate.toFixed(6);
    document.getElementById('backlashError').textContent = state.physics.backlash_error_ms.toFixed(2);
    document.getElementById('hydraulicError').textContent = state.physics.hydraulic_error_ms.toFixed(2);
    
    const dailyError = (state.physics.timing_error_ms * 86400 / 1000).toFixed(1);
    document.getElementById('dailyError').textContent = dailyError;
    
    if (state.vesselWaterLevels && state.vesselWaterLevels.length > 0) {
        const currentIdx = Math.floor(state.waterLevel / params.vessel_capacity) % params.vessel_count;
        const nextIdx = (currentIdx + 1) % params.vessel_count;
        const prevIdx = (currentIdx - 1 + params.vessel_count) % params.vessel_count;
        const vesselInfo = `#${prevIdx}:${(state.vesselWaterLevels[prevIdx] || 0).toFixed(2)} #${currentIdx}:${(state.vesselWaterLevels[currentIdx] || 0).toFixed(2)} #${nextIdx}:${(state.vesselWaterLevels[nextIdx] || 0).toFixed(2)}`;
        document.getElementById('vesselLevels').textContent = vesselInfo;
    }
}

function updateStatusDisplay() {
    const statusEl = document.getElementById('status');
    if (state.isLocked) {
        statusEl.textContent = '🔒 锁定';
        statusEl.className = 'data-value status-error';
    } else if (state.isPaused) {
        statusEl.textContent = '⏸ 暂停';
        statusEl.className = 'data-value status-warning';
    } else if (state.isRunning) {
        statusEl.textContent = '▶ 运行';
        statusEl.className = 'data-value status-normal';
    } else {
        statusEl.textContent = '⏹ 停止';
        statusEl.className = 'data-value';
    }
}

let lastTime = 0;
function animate(currentTime) {
    const deltaTime = Math.min((currentTime - lastTime) / 1000, 0.1);
    lastTime = currentTime;
    
    updatePhysics(deltaTime);
    draw();
    
    requestAnimationFrame(animate);
}

async function loadParams() {
    try {
        const response = await fetch('/api/params');
        const data = await response.json();
        if (data.id) {
            Object.assign(params, data);
            state.paramId = data.id;
            state.clepsydraWaterLevel = params.initial_clepsydra_level;
            state.vesselWaterLevels = new Array(params.vessel_count).fill(0);
            updateSliderDisplay();
        }
    } catch (error) {
        console.error('加载参数失败:', error);
    }
}

async function saveParams() {
    try {
        const method = state.paramId ? 'PUT' : 'POST';
        const url = state.paramId ? `/api/params/${state.paramId}` : '/api/params';
        
        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(params)
        });
        
        const data = await response.json();
        state.paramId = data.id;
        alert('参数保存成功！');
    } catch (error) {
        console.error('保存参数失败:', error);
        alert('保存参数失败');
    }
}

async function saveSnapshot() {
    if (!state.physics) {
        alert('请先开始模拟');
        return;
    }
    
    try {
        const snapshot = {
            param_id: state.paramId,
            flow_rate: params.flow_rate,
            fork_angle: params.fork_angle,
            wheel_speed_rpm: state.physics.wheel_speed_rpm,
            tick_interval_ms: state.physics.tick_interval_ms,
            timing_error_ms: state.physics.timing_error_ms,
            water_level: state.waterLevel,
            torque: state.physics.torque,
            is_locked: state.physics.is_locked,
            elapsed_sim_time: state.elapsedSimTime,
            clepsydra_water_level: state.clepsydraWaterLevel,
            actual_flow_rate: state.physics.actual_flow_rate,
            backlash_error_ms: state.physics.backlash_error_ms,
            hydraulic_error_ms: state.physics.hydraulic_error_ms,
            vessel_water_levels: state.vesselWaterLevels
        };
        
        const response = await fetch('/api/snapshots', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(snapshot)
        });
        
        await response.json();
        loadSnapshots();
        alert('快照保存成功！包含各壶水位数据。');
    } catch (error) {
        console.error('保存快照失败:', error);
        alert('保存快照失败');
    }
}

async function loadSnapshots() {
    try {
        const response = await fetch('/api/snapshots?limit=20');
        const snapshots = await response.json();
        
        const listEl = document.getElementById('snapshotList');
        if (snapshots.length === 0) {
            listEl.innerHTML = '<p class="empty">暂无快照</p>';
            return;
        }
        
        listEl.innerHTML = snapshots.map(s => {
            let vesselInfo = '';
            if (s.vessel_water_levels) {
                try {
                    const levels = typeof s.vessel_water_levels === 'string' 
                        ? JSON.parse(s.vessel_water_levels) 
                        : s.vessel_water_levels;
                    const avgLevel = levels.reduce((a, b) => a + b, 0) / levels.length;
                    vesselInfo = ` | 平均壶水位: ${avgLevel.toFixed(3)}`;
                } catch (e) {}
            }
            return `
            <div class="snapshot-item">
                <div class="time">${new Date(s.created_at).toLocaleString()}</div>
                <div class="stats">
                    转速: ${s.wheel_speed_rpm.toFixed(2)} RPM | 
                    日误差: ${(s.timing_error_ms * 86.4).toFixed(1)} s |
                    回差: ${s.backlash_error_ms ? s.backlash_error_ms.toFixed(2) : '0.00'} ms${vesselInfo}
                </div>
            </div>
        `}).join('');
    } catch (error) {
        console.error('加载快照失败:', error);
    }
}

function updateSliderDisplay() {
    document.getElementById('flowRate').value = params.flow_rate;
    document.getElementById('flowRateValue').textContent = params.flow_rate.toFixed(4);
    document.getElementById('forkAngle').value = params.fork_angle;
    document.getElementById('forkAngleValue').textContent = params.fork_angle;
    document.getElementById('wheelRadius').value = params.wheel_radius;
    document.getElementById('wheelRadiusValue').textContent = params.wheel_radius;
    document.getElementById('vesselCount').value = params.vessel_count;
    document.getElementById('vesselCountValue').textContent = params.vessel_count;
    document.getElementById('backlash').value = params.backlash;
    document.getElementById('backlashValue').textContent = params.backlash;
}

async function loadAncientTimers(dynasty = '') {
    try {
        const url = dynasty ? `/api/ancient-timers?dynasty=${encodeURIComponent(dynasty)}` : '/api/ancient-timers';
        const response = await fetch(url);
        state.ancientTimers = await response.json();
        renderAncientTimers();
    } catch (error) {
        console.error('加载古代计时器失败:', error);
        document.getElementById('ancientTimersList').innerHTML = 
            '<p class="empty" style="color:#f44336">加载失败</p>';
    }
}

function renderAncientTimers() {
    const listEl = document.getElementById('ancientTimersList');
    if (state.ancientTimers.length === 0) {
        listEl.innerHTML = '<p class="empty">暂无数据</p>';
        return;
    }
    
    listEl.innerHTML = state.ancientTimers.map(timer => {
        const selected = state.selectedTimer === timer.id ? 'selected' : '';
        return `
            <div class="timer-item ${selected}" data-id="${timer.id}">
                <div class="timer-name">${timer.name}</div>
                <div class="timer-dynasty">${timer.dynasty} · ${timer.year > 0 ? timer.year : '公元前' + (-timer.year)}年</div>
                <div class="timer-error">日误差: ${timer.daily_error_seconds.toFixed(0)}s · ${timer.accuracy_rating}</div>
            </div>
        `;
    }).join('');
    
    listEl.querySelectorAll('.timer-item').forEach(item => {
        item.addEventListener('click', () => {
            state.selectedTimer = parseInt(item.dataset.id);
            renderAncientTimers();
            showTimerDetail(state.selectedTimer);
        });
    });
}

async function showTimerDetail(timerId) {
    const timer = state.ancientTimers.find(t => t.id === timerId);
    if (!timer) return;
    
    alert(`【${timer.name}】\n朝代: ${timer.dynasty}\n年份: ${timer.year > 0 ? timer.year + '年' : '公元前' + (-timer.year) + '年'}\n发明者: ${timer.inventor}\n类型: ${timer.mechanism_type}\n日误差: ${timer.daily_error_seconds.toFixed(0)}秒\n等级: ${timer.accuracy_rating}\n\n${timer.description}\n\n历史意义: ${timer.historical_significance}`);
}

async function runPrecisionAnalysis() {
    const btn = document.getElementById('analyzePrecisionBtn');
    const panel = document.getElementById('precisionPanel');
    const results = document.getElementById('precisionResults');
    
    btn.disabled = true;
    btn.textContent = '分析中...';
    panel.style.display = 'block';
    results.innerHTML = '<p class="empty">正在执行精度分析，请稍候...</p>';
    
    try {
        const response = await fetch('/api/precision/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ params, analysis_type: 'comprehensive', samples: 50 })
        });
        
        const analysis = await response.json();
        renderPrecisionResults(analysis);
    } catch (error) {
        console.error('精度分析失败:', error);
        results.innerHTML = `<p class="empty" style="color:#f44336">分析失败: ${error.message}</p>`;
    } finally {
        btn.disabled = false;
        btn.textContent = '精度分析';
    }
}

function renderPrecisionResults(analysis) {
    const results = document.getElementById('precisionResults');
    
    function getQualityClass(value, thresholdGood, thresholdWarning) {
        if (value <= thresholdGood) return 'good';
        if (value <= thresholdWarning) return 'warning';
        return 'poor';
    }
    
    results.innerHTML = `
        <div class="precision-stat">
            <span class="stat-label">样本数量</span>
            <span class="stat-value">${analysis.sample_count}</span>
        </div>
        <div class="precision-stat">
            <span class="stat-label">平均日误差</span>
            <span class="stat-value ${getQualityClass(analysis.avg_daily_error, 100, 300)}">${analysis.avg_daily_error.toFixed(1)}s</span>
        </div>
        <div class="precision-stat">
            <span class="stat-label">误差范围</span>
            <span class="stat-value">${analysis.min_daily_error.toFixed(1)} ~ ${analysis.max_daily_error.toFixed(1)}s</span>
        </div>
        <div class="precision-stat">
            <span class="stat-label">标准差</span>
            <span class="stat-value">${analysis.std_dev_error.toFixed(2)}</span>
        </div>
        <div class="precision-stat">
            <span class="stat-label">稳定性指数</span>
            <span class="stat-value ${analysis.stability_index > 0.7 ? 'good' : analysis.stability_index > 0.5 ? 'warning' : 'poor'}">${(analysis.stability_index * 100).toFixed(1)}%</span>
        </div>
        <div class="precision-stat">
            <span class="stat-label">间隙敏感度</span>
            <span class="stat-value">${analysis.backlash_sensitivity.toFixed(1)}s/°</span>
        </div>
        <div class="precision-stat">
            <span class="stat-label">水力稳定性</span>
            <span class="stat-value ${analysis.hydraulic_stability > 0.8 ? 'good' : analysis.hydraulic_stability > 0.6 ? 'warning' : 'poor'}">${(analysis.hydraulic_stability * 100).toFixed(1)}%</span>
        </div>
        <div class="precision-stat">
            <span class="stat-label">推荐啮合间隙</span>
            <span class="stat-value good">${analysis.optimal_backlash.toFixed(1)}°</span>
        </div>
    `;
}

function setupEventListeners() {
    document.getElementById('flowRate').addEventListener('input', (e) => {
        params.flow_rate = parseFloat(e.target.value);
        document.getElementById('flowRateValue').textContent = params.flow_rate.toFixed(4);
        state.physics = calculatePhysics(params, state.waterLevel, state.clepsydraWaterLevel, state.vesselWaterLevels);
        state.isLocked = state.physics.is_locked === 1;
        updateDataDisplay();
        updateStatusDisplay();
    });
    
    document.getElementById('forkAngle').addEventListener('input', (e) => {
        params.fork_angle = parseFloat(e.target.value);
        document.getElementById('forkAngleValue').textContent = params.fork_angle;
        state.physics = calculatePhysics(params, state.waterLevel, state.clepsydraWaterLevel, state.vesselWaterLevels);
        state.isLocked = state.physics.is_locked === 1;
        updateDataDisplay();
        updateStatusDisplay();
    });
    
    document.getElementById('wheelRadius').addEventListener('input', (e) => {
        params.wheel_radius = parseFloat(e.target.value);
        document.getElementById('wheelRadiusValue').textContent = params.wheel_radius;
    });
    
    document.getElementById('vesselCount').addEventListener('input', (e) => {
        params.vessel_count = parseInt(e.target.value);
        document.getElementById('vesselCountValue').textContent = params.vessel_count;
        state.vesselWaterLevels = new Array(params.vessel_count).fill(0);
    });
    
    document.getElementById('backlash').addEventListener('input', (e) => {
        params.backlash = parseFloat(e.target.value);
        document.getElementById('backlashValue').textContent = params.backlash;
        state.physics = calculatePhysics(params, state.waterLevel, state.clepsydraWaterLevel, state.vesselWaterLevels);
        updateDataDisplay();
    });
    
    document.getElementById('startBtn').addEventListener('click', () => {
        if (state.isLocked) {
            alert('参数异常，无法启动！请调整流量(>0.001)和角度(5-85°)');
            return;
        }
        state.isRunning = true;
        state.isPaused = false;
        updateStatusDisplay();
    });
    
    document.getElementById('pauseBtn').addEventListener('click', () => {
        state.isPaused = !state.isPaused;
        updateStatusDisplay();
    });
    
    document.getElementById('resetBtn').addEventListener('click', () => {
        state.isRunning = false;
        state.isPaused = false;
        state.wheelAngle = 0;
        state.waterLevel = 0;
        state.elapsedSimTime = 0;
        state.tickCount = 0;
        state.isLocked = false;
        state.escapementPhase = 0;
        state.forkAnimation = 0;
        state.clepsydraWaterLevel = params.initial_clepsydra_level;
        state.vesselWaterLevels = new Array(params.vessel_count).fill(0);
        state.cumulativeBacklashError = 0;
        state.cumulativeHydraulicError = 0;
        state.errorHistory = { total: [], backlash: [], hydraulic: [] };
        state.physics = calculatePhysics(params, 0, state.clepsydraWaterLevel, state.vesselWaterLevels);
        updateDataDisplay();
        updateStatusDisplay();
    });
    
    document.getElementById('saveParamsBtn').addEventListener('click', saveParams);
    document.getElementById('saveSnapshotBtn').addEventListener('click', saveSnapshot);
    
    document.getElementById('timerDynastyFilter').addEventListener('change', (e) => {
        loadAncientTimers(e.target.value);
    });
    
    document.getElementById('analyzePrecisionBtn').addEventListener('click', runPrecisionAnalysis);
}

async function init() {
    await loadParams();
    state.vesselWaterLevels = new Array(params.vessel_count).fill(0);
    state.physics = calculatePhysics(params, 0, state.clepsydraWaterLevel, state.vesselWaterLevels);
    setupEventListeners();
    loadSnapshots();
    loadAncientTimers();
    updateStatusDisplay();
    requestAnimationFrame(animate);
}

init();
