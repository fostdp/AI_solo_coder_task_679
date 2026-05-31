const VariableHeadClepsydra = require('./VariableHeadClepsydra');
const IntermittentEscapement = require('./IntermittentEscapement');
const WheelInertia = require('./WheelInertia');

class AstronomicalClockFramework {
    constructor(params) {
        this.params = {
            flow_rate: params.flow_rate || 0.005,
            fork_angle: params.fork_angle || 45,
            wheel_radius: params.wheel_radius || 1.5,
            vessel_count: params.vessel_count || 36,
            vessel_capacity: params.vessel_capacity || 0.5,
            water_density: params.water_density || 1000,
            gravity: params.gravity || 9.81,
            backlash: params.backlash !== undefined ? params.backlash : 0.5,
            clepsydra_area: params.clepsydra_area || 0.1,
            outlet_area: params.outlet_area || 0.0001,
            initial_clepsydra_level: params.initial_clepsydra_level || 2.0
        };

        this.clepsydra = new VariableHeadClepsydra(this.params);
        this.escapement = new IntermittentEscapement(this.params);
        this.wheelInertia = new WheelInertia(this.params);

        this.totalWater = 0;
        this.elapsedSimTime = 0;
    }

    setClepsydraWaterLevel(level) {
        this.clepsydra.setWaterLevel(level);
    }

    setVesselWaterLevels(levels) {
        this.escapement.setVesselWaterLevels(levels);
    }

    setTotalWater(water) {
        this.totalWater = water;
    }

    calculateNominalFlowRate() {
        return this.params.flow_rate;
    }

    calculateActualFlowRate() {
        return this.clepsydra.getActualFlowRate();
    }

    calculateIdealTickInterval() {
        return this.escapement.getIdealTickInterval();
    }

    calculateActualTickInterval(actualFlowRate) {
        const idealTickInterval = this.calculateIdealTickInterval();
        const forkEfficiency = this.escapement.calculateForkEfficiency();
        const flowEfficiency = this.wheelInertia.calculateFlowEfficiency(actualFlowRate);
        
        let actualTickInterval = idealTickInterval / (forkEfficiency * flowEfficiency);
        
        const backlashError = this.escapement.calculateBacklashError();
        actualTickInterval += backlashError;
        
        return actualTickInterval;
    }

    calculateWheelSpeedRpm(actualTickInterval) {
        return (60000 / actualTickInterval) / this.params.vessel_count;
    }

    calculateTorque(actualFlowRate) {
        return this.wheelInertia.calculateTorque(actualFlowRate);
    }

    calculateTimingError(actualTickInterval) {
        return actualTickInterval - this.calculateIdealTickInterval();
    }

    calculateDailyError(timingErrorMs, actualTickInterval) {
        return timingErrorMs * 86400000 / (actualTickInterval * 1000);
    }

    isLocked(actualFlowRate) {
        return this.escapement.isLocked(actualFlowRate);
    }

    step(dt, customClepsydraLevel = null) {
        if (customClepsydraLevel !== null) {
            this.clepsydra.setWaterLevel(customClepsydraLevel);
        }

        const actualFlowRate = this.calculateActualFlowRate();
        
        this.escapement.updateVesselWaterLevels(this.totalWater);
        
        const actualTickInterval = this.calculateActualTickInterval(actualFlowRate);
        const timingError = this.calculateTimingError(actualTickInterval);
        const wheelSpeedRpm = this.calculateWheelSpeedRpm(actualTickInterval);
        const torque = this.calculateTorque(actualFlowRate);
        const isLocked = this.isLocked(actualFlowRate);
        
        const hydraulicError = this.clepsydra.calculateHydraulicError(this.clepsydra.currentLevel);
        const backlashError = this.escapement.calculateBacklashError();
        
        this.clepsydra.updateWaterLevel(dt);
        this.elapsedSimTime += dt;

        return {
            wheel_speed_rpm: wheelSpeedRpm,
            tick_interval_ms: actualTickInterval,
            timing_error_ms: timingError,
            daily_error_s: this.calculateDailyError(timingError, actualTickInterval),
            torque: torque,
            is_locked: isLocked ? 1 : 0,
            clepsydra_water_level: this.clepsydra.currentLevel,
            actual_flow_rate: actualFlowRate,
            backlash_error_ms: backlashError,
            hydraulic_error_ms: hydraulicError,
            vessel_water_levels: JSON.stringify(this.escapement.getVesselWaterLevels()),
            elapsed_sim_time: this.elapsedSimTime
        };
    }

    getFullState() {
        const actualFlowRate = this.calculateActualFlowRate();
        const actualTickInterval = this.calculateActualTickInterval(actualFlowRate);
        const timingError = this.calculateTimingError(actualTickInterval);

        return {
            params: { ...this.params },
            clepsydra: this.clepsydra.getState(),
            escapement: this.escapement.getState(this.totalWater),
            wheel_inertia: this.wheelInertia.getState(actualFlowRate),
            derived: {
                actual_tick_interval_ms: actualTickInterval,
                ideal_tick_interval_ms: this.calculateIdealTickInterval(),
                timing_error_ms: timingError,
                daily_error_s: this.calculateDailyError(timingError, actualTickInterval),
                wheel_speed_rpm: this.calculateWheelSpeedRpm(actualTickInterval),
                is_locked: this.isLocked(actualFlowRate) ? 1 : 0
            }
        };
    }

    static calculatePhysics(params, waterLevel, elapsedTime, clepsydraWaterLevel, vesselWaterLevels) {
        const clock = new AstronomicalClockFramework(params);
        clock.setTotalWater(waterLevel);
        clock.setClepsydraWaterLevel(clepsydraWaterLevel);
        if (vesselWaterLevels) {
            clock.setVesselWaterLevels(vesselWaterLevels);
        }
        
        const result = clock.step(0.016, clepsydraWaterLevel);
        
        return {
            wheel_speed_rpm: result.wheel_speed_rpm,
            tick_interval_ms: result.tick_interval_ms,
            timing_error_ms: result.timing_error_ms,
            torque: result.torque,
            is_locked: result.is_locked,
            clepsydra_water_level: result.clepsydra_water_level,
            actual_flow_rate: result.actual_flow_rate,
            backlash_error_ms: result.backlash_error_ms,
            hydraulic_error_ms: result.hydraulic_error_ms,
            vessel_water_levels: result.vessel_water_levels
        };
    }
}

module.exports = AstronomicalClockFramework;
