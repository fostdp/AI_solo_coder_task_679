class IntermittentEscapement {
    constructor(params) {
        this.vesselCount = params.vessel_count || 36;
        this.vesselCapacity = params.vessel_capacity || 0.5;
        this.forkAngle = params.fork_angle || 45;
        this.backlash = params.backlash !== undefined ? params.backlash : 0.5;
        this.waterDensity = params.water_density || 1000;
        this.gravity = params.gravity || 9.81;
        this.wheelRadius = params.wheel_radius || 1.5;
        
        this.vesselWaterLevels = new Array(this.vesselCount).fill(0);
    }

    getIdealTickInterval() {
        return 60000 / (this.vesselCount * 10);
    }

    calculateBacklashError() {
        const idealTickInterval = this.getIdealTickInterval();
        const backlashAngle = this.backlash * Math.PI / 180;
        const anglePerVessel = 2 * Math.PI / this.vesselCount;
        const backlashTime = (backlashAngle / anglePerVessel) * idealTickInterval;
        const forkFactor = 1 + Math.sin(this.forkAngle * Math.PI / 180) * 0.5;
        return backlashTime * forkFactor;
    }

    calculateForkEfficiency() {
        return Math.sin(this.forkAngle * Math.PI / 180);
    }

    updateVesselWaterLevels(totalWater) {
        const currentVesselFill = totalWater % this.vesselCapacity;
        const filledVessels = Math.floor(totalWater / this.vesselCapacity);
        const currentVesselIndex = filledVessels % this.vesselCount;
        
        this.vesselWaterLevels[currentVesselIndex] = currentVesselFill;
        
        for (let i = 0; i < this.vesselCount; i++) {
            if (i !== currentVesselIndex) {
                const vesselFilledOrder = (i - filledVessels + this.vesselCount) % this.vesselCount;
                if (vesselFilledOrder < filledVessels % this.vesselCount || filledVessels >= this.vesselCount) {
                    this.vesselWaterLevels[i] = this.vesselCapacity;
                } else {
                    this.vesselWaterLevels[i] = 0;
                }
            }
        }
        
        return {
            currentVesselFill,
            filledVessels,
            currentVesselIndex,
            vesselWaterLevels: [...this.vesselWaterLevels]
        };
    }

    getVesselWaterLevels() {
        return [...this.vesselWaterLevels];
    }

    setVesselWaterLevels(levels) {
        if (levels && levels.length === this.vesselCount) {
            this.vesselWaterLevels = [...levels];
        }
    }

    isLocked(actualFlowRate) {
        return this.forkAngle < 5 || this.forkAngle > 85 || actualFlowRate < 0.001;
    }

    getState(totalWater = 0) {
        const vesselInfo = this.updateVesselWaterLevels(totalWater);
        return {
            vessel_count: this.vesselCount,
            vessel_capacity: this.vesselCapacity,
            fork_angle: this.forkAngle,
            backlash: this.backlash,
            backlash_error_ms: this.calculateBacklashError(),
            fork_efficiency: this.calculateForkEfficiency(),
            ideal_tick_interval_ms: this.getIdealTickInterval(),
            current_vessel_index: vesselInfo.currentVesselIndex,
            current_vessel_fill: vesselInfo.currentVesselFill,
            filled_vessels: vesselInfo.filledVessels,
            vessel_water_levels: vesselInfo.vesselWaterLevels
        };
    }
}

module.exports = IntermittentEscapement;
