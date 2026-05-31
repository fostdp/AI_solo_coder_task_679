class VariableHeadClepsydra {
    constructor(params) {
        this.clepsydraArea = params.clepsydra_area || 0.1;
        this.outletArea = params.outlet_area || 0.0001;
        this.initialLevel = params.initial_clepsydra_level || 2.0;
        this.gravity = params.gravity || 9.81;
        this.currentLevel = this.initialLevel;
    }

    getIdealFlowRate() {
        const idealVelocity = Math.sqrt(2 * this.gravity * this.initialLevel);
        return this.outletArea * idealVelocity;
    }

    getActualFlowRate(waterLevel = this.currentLevel) {
        if (waterLevel <= 0) return 0;
        const velocity = Math.sqrt(2 * this.gravity * waterLevel);
        return this.outletArea * velocity;
    }

    calculateHydraulicError(currentLevel) {
        const idealFlow = this.getIdealFlowRate();
        if (idealFlow === 0) return 0;
        const actualFlow = this.getActualFlowRate(currentLevel);
        return Math.abs(actualFlow - idealFlow) / idealFlow * 1000;
    }

    updateWaterLevel(dt, customFlowRate = null) {
        const flowRate = customFlowRate !== null ? customFlowRate : this.getActualFlowRate();
        const outflowVolume = flowRate * dt;
        this.currentLevel = Math.max(0, this.currentLevel - outflowVolume / this.clepsydraArea);
        return this.currentLevel;
    }

    setWaterLevel(level) {
        this.currentLevel = Math.max(0, level);
    }

    getState() {
        return {
            current_level: this.currentLevel,
            actual_flow_rate: this.getActualFlowRate(),
            ideal_flow_rate: this.getIdealFlowRate(),
            hydraulic_error_ms: this.calculateHydraulicError(this.currentLevel)
        };
    }
}

module.exports = VariableHeadClepsydra;
