class WheelInertia {
    constructor(params) {
        this.wheelRadius = params.wheel_radius || 1.5;
        this.vesselCount = params.vessel_count || 36;
        this.vesselCapacity = params.vessel_capacity || 0.5;
        this.waterDensity = params.water_density || 1000;
        this.gravity = params.gravity || 9.81;
        this.forkAngle = params.fork_angle || 45;
    }

    calculateMomentOfInertia() {
        return 0.5 * this.waterDensity * this.vesselCapacity * 
               this.vesselCount * this.wheelRadius * this.wheelRadius;
    }

    calculateTorque(actualFlowRate) {
        return actualFlowRate * this.waterDensity * this.gravity * 
               this.wheelRadius * Math.sin(this.forkAngle * Math.PI / 180);
    }

    calculateAngularAcceleration(actualFlowRate) {
        const torque = this.calculateTorque(actualFlowRate);
        const momentOfInertia = this.calculateMomentOfInertia();
        return torque / momentOfInertia;
    }

    calculateFlowEfficiency(actualFlowRate, nominalFlowRate = 0.01) {
        return Math.min(actualFlowRate / nominalFlowRate, 1.0);
    }

    getState(actualFlowRate) {
        return {
            wheel_radius: this.wheelRadius,
            moment_of_inertia: this.calculateMomentOfInertia(),
            torque: this.calculateTorque(actualFlowRate),
            angular_acceleration: this.calculateAngularAcceleration(actualFlowRate),
            flow_efficiency: this.calculateFlowEfficiency(actualFlowRate)
        };
    }
}

module.exports = WheelInertia;
