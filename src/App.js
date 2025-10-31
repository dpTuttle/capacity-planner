import React, { useState, useMemo } from 'react';
import { Download, Play, Settings, AlertCircle, Calendar, Users, Package } from 'lucide-react';

const CapacityPlanner = () => {
  // Process Table State
  const [processTable, setProcessTable] = useState([
    { name: 'Isolation', dayOffset: 0, hours: 3, mfgPeople: 5, qaStaff: 1, vesselSize: 'T-25', vesselQty: 1, incubatorType: 'CO2', incubationDuration: 72, stage: 1 },
    { name: 'P0 Feed', dayOffset: 3, hours: 2, mfgPeople: 4, qaStaff: 1, vesselSize: 'T-25', vesselQty: 1, incubatorType: 'CO2', incubationDuration: 48, stage: 1 },
    { name: 'P0 Passage', dayOffset: 5, hours: 3, mfgPeople: 4, qaStaff: 1, vesselSize: 'CS1', vesselQty: 1, incubatorType: 'CO2', incubationDuration: 96, stage: 1 },
    { name: 'P1 Passage', dayOffset: 9, hours: 3, mfgPeople: 5, qaStaff: 1, vesselSize: 'CS5', vesselQty: 1, incubatorType: 'CO2', incubationDuration: 48, stage: 1 },
    { name: 'P2 Feed', dayOffset: 11, hours: 2, mfgPeople: 4, qaStaff: 1, vesselSize: 'CS5', vesselQty: 1, incubatorType: 'CO2', incubationDuration: 48, stage: 1 },
    { name: 'P2 Freeze', dayOffset: 13, hours: 5, mfgPeople: 5, qaStaff: 1, vesselSize: '-', vesselQty: 1, incubatorType: '-', incubationDuration: 0, stage: 1 },
    { name: 'P2 Thaw', dayOffset: 0, hours: 3, mfgPeople: 5, qaStaff: 1, vesselSize: 'CS10', vesselQty: 1, incubatorType: 'CO2', incubationDuration: 96, stage: 2 },
    { name: 'P3 Move', dayOffset: 4, hours: 3, mfgPeople: 4, qaStaff: 1, vesselSize: 'CS10', vesselQty: 1,incubatorType: 'Low Oxygen', incubationDuration: 24, stage: 2 },
    { name: 'Harvest', dayOffset: 5, hours: 12, mfgPeople: 5, qaStaff: 1, vesselSize: '-', vesselQty: 1, incubatorType: '-', incubationDuration: 0, stage: 2 }
  ]);

  // Facility Configuration - Suite Level
  const [suites, setSuites] = useState([
    { id: 1, name: 'Suite 1', rooms: 3, bscsPerRoom: 2 },
    { id: 2, name: 'Suite 2', rooms: 3, bscsPerRoom: 2 }
  ]);
  
  const [facilityConfig, setFacilityConfig] = useState({
    cleaningTime: 0.5, // hours
    stageGapDays: 5,
    maxDelayDays: 999,  // Maximum delay threshold in days
    bscDowntimePct: 15, // new add this
  });

  // Incubator Configuration
  const [incubatorConfig, setIncubatorConfig] = useState({
    co2CountPerSuite: 4,
    lowOxygenCountPerSuite: 2,
    co2Capacity: {
      'T-25': 50,
      'T-75': 20,
      'CS1': 6,
      'CS5': 6,
      'CS10': 6
    },
    lowOxygenCapacity: {
      'T-25': 50,
      'T-75': 20,
      'CS1': 4,
      'CS5': 4,
      'CS10': 4
    },
    patientsPerIncubator: 1
  });

  // Workforce Configuration
  const [workforceConfig, setWorkforceConfig] = useState({
    mfgOperators: 20,
    qaOperators: 8,
    qcOperators: 6,
    mfgShifts: 2,
    mfgHoursPerShift: 10,
    mfgAvailability: 0.8,
    qaShifts: 2,
    qaHoursPerShift: 8,
    qaAvailability: 0.8,
    qcShifts: 1,
    qcHoursPerShift: 8,
    qcAvailability: 0.8,
    workingDaysPerWeek: 5,
    envMonitoringRooms: 2,
    envMonitoringDowntime: 3,
    kittingHoursPerBatch: 2,
    recordReviewHoursPerBatch: 3
  });

  // Simulation Parameters
  const [simParams, setSimParams] = useState({
    durationMonths: 6
  });

  const [activeTab, setActiveTab] = useState('unconstrained');
  const [calculationResults, setCalculationResults] = useState(null);
  const [isCalculating, setIsCalculating] = useState(false);

  // Helper Functions
  const getTotalBSCs = () => suites.reduce((sum, suite) => sum + (suite.rooms * suite.bscsPerRoom), 0);
  const getTotalRooms = () => suites.reduce((sum, suite) => sum + suite.rooms, 0);
  
  const addSuite = () => {
    const newId = Math.max(...suites.map(s => s.id), 0) + 1;
    setSuites([...suites, { id: newId, name: `Suite ${newId}`, rooms: 3, bscsPerRoom: 2 }]);
  };
  
  const removeSuite = (id) => {
    if (suites.length > 1) {
      setSuites(suites.filter(s => s.id !== id));
    }
  };
  
  const updateSuite = (id, field, value) => {
    setSuites(suites.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  // ------------------- INCUBATOR LOGIC HELPERS -------------------

function getIncubatorCapacityForVessel(incubatorConfig, incubatorType, vesselType) {
  const capacityMap = incubatorType === 'CO2'
    ? incubatorConfig.co2Capacity
    : incubatorConfig.lowOxygenCapacity;

  // Default to 1 if vessel type missing or invalid
  return (capacityMap && capacityMap[vesselType]) ? capacityMap[vesselType] : 1;
}

function canFitInIncubator(incubator, start, end) {
  for (let h = Math.floor(start); h < Math.ceil(end); h++) {
    if (incubator[h]) return false;
  }
  return true;
}

function reserveIncubatorHours(incubator, start, end) {
  for (let h = Math.floor(start); h < Math.ceil(end); h++) {
    incubator[h] = 1;
  }
}

function findAvailableIncubators(incubators, start, end, countNeeded) {
  const chosen = [];
  for (let i = 0; i < incubators.length && chosen.length < countNeeded; i++) {
    if (canFitInIncubator(incubators[i], start, end)) {
      chosen.push(i);
    }
  }
  return (chosen.length >= countNeeded) ? chosen : null;
}

function reserveIncubatorWindow(inc, start, end) {
  for (let h = Math.floor(start); h < Math.ceil(end); h++) {
    inc[h] = (inc[h] || 0) + 1;
  }
}

  // FTE coverage calculator
  const ftesRequired = ({
    avgConcurrent,              // e.g., avgMfgStaff or avgQaStaff
    operatingHoursPerWeek,      // e.g., 168 for 24/7; or workforceConfig.workingDaysPerWeek * 24
    contractHoursPerFTE = 40,   // standard weekly hours per person
    availability = 0.85         // e.g., workforceConfig.mfgAvailability or qaAvailability
  }) => {
    if (avgConcurrent <= 0 || operatingHoursPerWeek <= 0 || contractHoursPerFTE <= 0 || availability <= 0) return 0;
    return Math.ceil((avgConcurrent * operatingHoursPerWeek) / (contractHoursPerFTE * availability));
  };

  // NEW: Suite-aware BSC helper functions
  const getSuiteBSCRange = (suiteIndex) => {
    let startBSC = 0;
    for (let i = 0; i < suiteIndex; i++) {
      startBSC += suites[i].rooms * suites[i].bscsPerRoom;
    }
    const endBSC = startBSC + (suites[suiteIndex].rooms * suites[suiteIndex].bscsPerRoom);
    return { startBSC, endBSC };
  };
  
  const getSuiteFromBSC = (bscIndex) => {
    let cumulativeBSCs = 0;
    for (let i = 0; i < suites.length; i++) {
      const suiteBSCs = suites[i].rooms * suites[i].bscsPerRoom;
      if (bscIndex < cumulativeBSCs + suiteBSCs) {
        return i;
      }
      cumulativeBSCs += suiteBSCs;
    }
    return -1;
  };

  // Scheduling Engine - TRUE UNCONSTRAINED (All BSCs pooled)
  const calculateUnconstrainedCapacity = () => {
    const durationHours = simParams.durationMonths * 30 * 24;
    const durationDays = Math.floor(durationHours / 24);
    
    
    console.log('\n=== TRUE UNCONSTRAINED SCHEDULING (POOLED BSCs) ===');
    console.log(`Duration: ${durationDays} days (${simParams.durationMonths} months)`);
    
    // CRITICAL DIFFERENCE: Pool ALL BSCs across ALL suites
    const totalBSCs = getTotalBSCs();
    
    const bscDowntimeFraction = (facilityConfig.bscDowntimePct ?? 0) / 100;

    // ✅ new safety block
    if (bscDowntimeFraction >= 1) {
      console.log('100% downtime — no BSC capacity.');
      return {
        schedule: [],
        monthlyCapacity: Array(simParams.durationMonths).fill(0),
        totalCapacity: 0,
        batchesScheduled: 0,
        staffRequirements: { peakMfgStaff: 0, peakQaStaff: 0, avgMfgStaff: 0, avgQaStaff: 0 },
        utilizationMetrics: { bscUtilization: 0, co2Utilization: 0, lowO2Utilization: 0, bottleneck: 'None' },
        hiringRequirements: { mfgFTE: 0, qaFTE: 0 }
      };
    }

    // ✅ reduce BSCs based on downtime percent
    const effectiveBSCs = Math.floor(totalBSCs * (1 - bscDowntimeFraction));
    if (effectiveBSCs < 1) {
      console.log('Effective BSC count <1, treating as zero capacity.');
      return {
        schedule: [],
        monthlyCapacity: Array(simParams.durationMonths).fill(0),
        totalCapacity: 0,
        batchesScheduled: 0,
        staffRequirements: { peakMfgStaff: 0, peakQaStaff: 0, avgMfgStaff: 0, avgQaStaff: 0 },
        utilizationMetrics: { bscUtilization: 0, co2Utilization: 0, lowO2Utilization: 0, bottleneck: 'None' },
        hiringRequirements: { mfgFTE: 0, qaFTE: 0 }
      };
    }
    // ✅ ADD THIS LINE ↓↓↓
    const bscAvailability = Array(effectiveBSCs).fill(0);

      // scaling factor for downtime effect
    const downtimeScale = 1 / (1 - bscDowntimeFraction);

    
    console.log(`Total BSCs available (all suites): ${totalBSCs}`);
    
    // Pool ALL incubators across ALL suites
    const totalCO2Incubators = incubatorConfig.co2CountPerSuite * suites.length* incubatorConfig.patientsPerIncubator;;
    const totalLowO2Incubators = incubatorConfig.lowOxygenCountPerSuite * suites.length* incubatorConfig.patientsPerIncubator;;
    const incubatorUsage = {
      'CO2': Array(totalCO2Incubators).fill().map(() => ({})),
      'Low Oxygen': Array(totalLowO2Incubators).fill().map(() => ({}))
    };
    
    console.log(`Total Incubators: ${totalCO2Incubators} CO2, ${totalLowO2Incubators} Low Oxygen`);
    
    // Track workforce usage by hour
    const hourlyMfgUsed = Array(durationHours).fill(0);
    const hourlyQaUsed = Array(durationHours).fill(0);
    
    // Calculate available staff per hour
    const mfgAvailablePerHour = workforceConfig.mfgOperators * workforceConfig.mfgAvailability;
    const qaAvailablePerHour = workforceConfig.qaOperators * workforceConfig.qaAvailability;
    
    let batchId = 1;
    let schedule = [];
    let monthlyCapacity = Array(simParams.durationMonths).fill(0);
    
    // Adaptive scheduling frequency based on total BSC count
    const hoursPerAttempt = Math.max(0.5, Math.min(4, 12 / totalBSCs));
    console.log(`Attempting to schedule batch every ${hoursPerAttempt} hours`);
    
    // Multi-pass scheduling
    let passNumber = 1;
    let batchesAddedInPass = 0;
    const maxPasses = 20;
    
    do {
      batchesAddedInPass = 0;
      let failuresInPass = 0;
      
      // Try to schedule batches throughout the period
      for (let hour = 0; hour < durationHours; hour += hoursPerAttempt) {
        // Check if we're within working days
        const dayOfWeek = Math.floor(hour / 24) % 7;
        const isWorkingDay = dayOfWeek < workforceConfig.workingDaysPerWeek;
        
        // if (!isWorkingDay && passNumber === 1) continue; // Skip weekends on first pass
        
        // Try to schedule a batch
        const batch = scheduleUnconstrainedBatch(
          batchId, 
          hour, 
          bscAvailability, 
          incubatorUsage,
          hourlyMfgUsed,
          hourlyQaUsed,
          mfgAvailablePerHour,
          qaAvailablePerHour,
          durationHours,
          downtimeScale,
          bscDowntimeFraction
        );

        // ✅ New safe-guard checks
        if (!batch || batch.skip) { failuresInPass++; continue; }  // << must have
              
        if (batch && batch.completionHour <= durationHours) {
          // Accept every valid batch (ignore workforce constraints)
          schedule.push(...batch.processes);
        
          // Update workforce tracking purely for reporting
          for (const proc of batch.processes) {
            for (let h = proc.startHour; h < proc.endHour; h++) {
              const hourIdx = Math.floor(h);
              if (hourIdx < durationHours) {
                hourlyMfgUsed[hourIdx] += proc.mfgPeople;
                hourlyQaUsed[hourIdx] += proc.qaStaff;
              }
            }
          }
        
          // Monthly completion count
          const completionMonth = Math.floor(batch.completionHour / (30 * 24));
          if (completionMonth < simParams.durationMonths) {
            monthlyCapacity[completionMonth]++;
          }
        
          batchesAddedInPass++;
          batchId++;
        } else {
          failuresInPass++;
        }
      }
      
      console.log(`Pass ${passNumber}: Added ${batchesAddedInPass} batches, ${failuresInPass} failures`);
      passNumber++;
      
      // Stop if no progress OR too many failures (safety for long-delay scenarios)
      if ((batchesAddedInPass === 0 && passNumber > 3) || failuresInPass > 100000) {
        console.log('Stopping - capacity saturated or excessive failures');
        break;
      }

      const failPct = ((failuresInPass / (failuresInPass + batchesAddedInPass)) * 100).toFixed(1);
      console.log(`Pass ${passNumber}: Added ${batchesAddedInPass}, Failures ${failuresInPass} (${failPct}% rejected)`);  
      
    } while (batchesAddedInPass > 0 && passNumber <= maxPasses);
    
    const totalBatches = batchId - 1;
    
    // Calculate peak staff requirements
    const peakMfgStaff = Math.max(...hourlyMfgUsed);
    const peakQaStaff = Math.max(...hourlyQaUsed);
    const avgMfgStaff = Math.ceil(hourlyMfgUsed.reduce((a, b) => a + b, 0) / durationHours);
    const avgQaStaff = Math.ceil(hourlyQaUsed.reduce((a, b) => a + b, 0) / durationHours);

    // Decide your operating hours basis for hiring:
    const operatingHoursPerWeek = 24 * 7; 
    // If you want it tied to your suite input (workweek):
    // const operatingHoursPerWeek = workforceConfig.workingDaysPerWeek * 24;

    // Use your existing availability percents
    const mfgAvail = workforceConfig.mfgAvailability; // e.g., 0.8
    const qaAvail  = workforceConfig.qaAvailability;  // e.g., 0.8

    // If you store a contract hours value, use it; otherwise default 40
    const contractHoursPerFTE = workforceConfig.contractHoursPerFTE || 40;

    // Convert average concurrent to hires required
    const mfgFTERequired = ftesRequired({
      avgConcurrent: avgMfgStaff,
      operatingHoursPerWeek,
      contractHoursPerFTE,
      availability: mfgAvail
    });

    const qaFTERequired = ftesRequired({
      avgConcurrent: avgQaStaff,
      operatingHoursPerWeek,
      contractHoursPerFTE,
      availability: qaAvail
    });

    // ------ UTILIZATION METRICS (all as 0–1 numbers) ------

    // BSCs
    const bscUsedHours = schedule.reduce((s, p) => s + (p.endHour - p.startHour), 0);
    const bscUtil = (totalBSCs > 0 && durationHours > 0)
      ? bscUsedHours / (totalBSCs * durationHours)
      : 0;

    // Incubators (count unique integer hours only, within horizon)
    const co2IncCount = (incubatorUsage['CO2']?.length ?? 0) * incubatorConfig.patientsPerIncubator;
    const lowO2IncCount = (incubatorUsage['Low Oxygen']?.length ?? 0) * incubatorConfig.patientsPerIncubator;   

    let co2UsedHours = 0, lowO2UsedHours = 0;
    for (const [type, incs] of Object.entries(incubatorUsage)) {
      for (const inc of incs) {
        const used = Object.keys(inc).map(k => +k).filter(h => h >= 0 && h < durationHours).length;
        if (type === 'CO2') co2UsedHours += used; else if (type === 'Low Oxygen') lowO2UsedHours += used;
      }
    }
    const co2Util = (co2IncCount > 0 && durationHours > 0) ? co2UsedHours / (co2IncCount * durationHours) : 0;
    const lowO2Util = (lowO2IncCount > 0 && durationHours > 0) ? lowO2UsedHours / (lowO2IncCount * durationHours) : 0;

    // --- derive total available operator hours per FTE per year ---
    const hoursPerWeek = 40;                           // or pull from config
    const weeksPerYear = 52;
    const effectiveHoursPerFTE =
      hoursPerWeek * weeksPerYear * workforceConfig.mfgAvailability;  // e.g. 40*52*0.85 = 1768 hrs/FTE/year

    // --- total labor hours used by the schedule ---
    const mfgHoursUsed = hourlyMfgUsed.reduce((a, b) => a + b, 0);


    // --- utilization of your existing workforce ---
    const mfgUtil =
      workforceConfig.mfgOperators > 0
        ? (mfgFTERequired / workforceConfig.mfgOperators)
        : 0;

    // Pick bottleneck by highest numeric utilization (all 0–1 now)
    const utilArray = [bscUtil, co2Util, lowO2Util];
    const labels = ['BSCs (Cabinets)', 'CO₂ Incubators', 'Low-O₂ Incubators'];
    const idxMax = utilArray.indexOf(Math.max(...utilArray));
    const bottleneck = labels[idxMax];

    // Save raw numbers; format in UI
    const utilizationMetrics = {
      bscUtilization: (bscUtil * 100).toFixed(1),
      co2Utilization: (co2Util * 100).toFixed(1),
      lowO2Utilization: (lowO2Util * 100).toFixed(1),
      bottleneck
    };

    // (include utilizationMetrics in your existing return payload)
        
    console.log('\n=== UNCONSTRAINED RESULTS ===');
    console.log(`Total Batches: ${totalBatches}`);
    console.log(`Monthly Average: ${Math.round(totalBatches / simParams.durationMonths)}`);
    console.log(`Peak MFG Staff: ${Math.ceil(peakMfgStaff)}`);
    console.log(`Peak QA Staff: ${Math.ceil(peakQaStaff)}`);
    const totalBSCHoursUsed = schedule.reduce((sum, p) => sum + (p.endHour - p.startHour), 0);
    console.log(`BSC Utilization: ${(totalBSCHoursUsed / (totalBSCs * durationHours) * 100).toFixed(1)}%`);
    console.log(`Hiring (MFG): ~${mfgFTERequired} FTE`);
    console.log(`Hiring (QA):  ~${qaFTERequired} FTE`);
    console.log('==============================\n');
   // console.log('Example CO2 incubator hour values:', incubatorUsage['CO2'][0]);
  

    
    return {
      schedule,
      monthlyCapacity,
      totalCapacity: totalBatches,
      batchesScheduled: totalBatches,
      qaUtilization: ((avgQaStaff / qaAvailablePerHour) * 100).toFixed(1),
      utilizationMetrics,
      staffRequirements: {
        peakMfgStaff: Math.ceil(peakMfgStaff),
        peakQaStaff: Math.ceil(peakQaStaff),
        avgMfgStaff: avgMfgStaff.toFixed(1),
        avgQaStaff: avgQaStaff.toFixed(1)
      },
      hiringRequirements: {
        basis: {
          operatingHoursPerWeek,
          contractHoursPerFTE,
          mfgAvailability: mfgAvail,
          qaAvailability: qaAvail
        },
        mfgFTE: mfgFTERequired,
        qaFTE: qaFTERequired
      }
    };
  };

  // NEW: Schedule batch in truly unconstrained mode - any BSC, any suite
  const scheduleUnconstrainedBatch = (batchId, startHour, bscAvailability, incubatorUsage, 
                                       hourlyMfgUsed, hourlyQaUsed, mfgAvailablePerHour, 
                                       qaAvailablePerHour, durationHours,downtimeScale,bscDowntimeFraction) => {
    const batchProcesses = [];
    const maxDelayHours = facilityConfig.maxDelayDays * 24;
    
    // Check if ANY BSC is available within reasonable time
    const earliestBSC = Math.min(...bscAvailability);
    if (!isFinite(earliestBSC)) return {skip : true}; // safety: no valid BSC time found

    // Prevent runaway scheduling: skip instead of aborting everything
    if (earliestBSC > startHour + maxDelayHours) {
      return { skip:true }; // All BSCs booked too far ahead
    }
    
    // Schedule Stage 1 processes
    const stage1Processes = processTable.filter(p => p.stage === 1);
    let lastStage1IncubationEnd = startHour;
    let lastStage1ProcessEnd = startHour;   // 🆕 added line
    
    for (const process of stage1Processes) {
      const intendedStart = startHour + (process.dayOffset * 24);
      
      // Find ANY available BSC across all suites
     // --- Force assignment to earliest available BSC (no skip if all booked) ---
      let bestBSC = 0;
      let bestStartTime = bscAvailability[0];

      for (let i = 1; i < bscAvailability.length; i++) {
        if (bscAvailability[i] < bestStartTime) {
          bestBSC = i;
          bestStartTime = bscAvailability[i];
        }
      }

      // Always use earliest BSC; ignore intendedStart delay for unconstrained runs
      if (!isFinite(bestStartTime)) return { skip: true };
      
      const processEndHour = bestStartTime + process.hours;
      const incubationEndHour = processEndHour + process.incubationDuration;

      // 🆕 update tracker for process end
      lastStage1ProcessEnd = Math.max(lastStage1ProcessEnd, processEndHour);  
      
      // ---- INCUBATOR ASSIGNMENT (Stage 1) ----
      let incubatorIndex = -1;
      let actualIncubationEnd = incubationEndHour;

      if (process.incubatorType !== '-') {
        const incType = process.incubatorType;
        const incubators = incubatorUsage[incType];

        const vesselType = process.vesselSize ?? '-';
        const vesselQty = Number(process.vesselQty ?? 1);

        const capacityPerInc = getIncubatorCapacityForVessel(incubatorConfig, incType, vesselType);
        const incubatorsNeeded = Math.max(1, Math.ceil(vesselQty / Math.max(1, capacityPerInc)));

        const intendedStart = processEndHour;
        const intendedEnd = incubationEndHour;

        let chosen = findAvailableIncubators(incubators, intendedStart, intendedEnd, incubatorsNeeded);

        if (!chosen) {
          const maxDelay = facilityConfig.maxDelayDays * 24;
          const dur = intendedEnd - intendedStart;
          for (let delay = 1; delay <= maxDelay; delay++) {
            chosen = findAvailableIncubators(incubators, intendedStart + delay, intendedStart + delay + dur, incubatorsNeeded);
            if (chosen) {
              actualIncubationEnd = intendedStart + delay + dur;
              for (const idx of chosen) reserveIncubatorWindow(incubators[idx], intendedStart + delay, intendedStart + delay + dur);
              break;
            }
          }
          if (!chosen) return { skip: true };
        } else {
          for (const idx of chosen) reserveIncubatorWindow(incubators[idx], intendedStart, intendedEnd);
        }

        incubatorIndex = chosen[0]; // for legacy fields
      }
      
      // Update BSC availability - only for process time + cleaning
      // Apply BSC downtime factor to simulate cleaning/reset between processes
      // scaling factor for downtime effect
      const downtimeHours = (process.hours + facilityConfig.cleaningTime) * bscDowntimeFraction;
      bscAvailability[bestBSC] = processEndHour + facilityConfig.cleaningTime + downtimeHours;
      
      // Determine which suite this BSC belongs to for reporting
      const suiteIndex = getSuiteFromBSC(bestBSC);
      const suiteName = suiteIndex >= 0 ? suites[suiteIndex].name : 'Unknown';
      
      batchProcesses.push({
        batchId,
        processName: process.name,
        startHour: bestStartTime,
        endHour: processEndHour,
        incubationEndHour: actualIncubationEnd,
        bscIndex: bestBSC,
        suiteIndex,
        suiteName,
        incubatorIndex,
        incubatorType: process.incubatorType,
        mfgPeople: process.mfgPeople,
        qaStaff: process.qaStaff,
        stage: process.stage
      });
      
      lastStage1IncubationEnd = Math.max(lastStage1IncubationEnd, actualIncubationEnd);
    }
    
    // Schedule Stage 2 processes
    const stage2Start = lastStage1ProcessEnd + (facilityConfig.stageGapDays * 24);
    const stage2Processes = processTable.filter(p => p.stage === 2);
    let batchCompletionHour = stage2Start;
    
    for (const process of stage2Processes) {
      const intendedStart = stage2Start + (process.dayOffset * 24);
      
      // Find ANY available BSC
      // --- Force assignment to earliest available BSC (no skip if all booked) ---
      let bestBSC = 0;
      let bestStartTime = bscAvailability[0];

      for (let i = 1; i < bscAvailability.length; i++) {
        if (bscAvailability[i] < bestStartTime) {
          bestBSC = i;
          bestStartTime = bscAvailability[i];
        }
      }

      if (!isFinite(bestStartTime)) return { skip: true };
      
      const processEndHour = bestStartTime + process.hours;
      const incubationEndHour = processEndHour + process.incubationDuration;
      
      // ----- Incubator reservation (Stage 2) -----
      let incubatorIndex = -1;
      let actualIncubationEnd = incubationEndHour;

      if (process.incubatorType !== '-') {
        const incType = process.incubatorType;
        const incubators = incubatorUsage[incType];

        const vesselType = process.vesselSize ?? '-';
        const vesselQty = Number(process.vesselQty ?? 1);

        const capacityPerInc = getIncubatorCapacityForVessel(incubatorConfig, incType, vesselType);
        const incubatorsNeeded = Math.max(1, Math.ceil(vesselQty / Math.max(1, capacityPerInc)));

        const intendedStart = processEndHour;
        const intendedEnd = incubationEndHour;

        let chosen = findAvailableIncubators(incubators, intendedStart, intendedEnd, incubatorsNeeded);

        if (!chosen) {
          const maxDelay = facilityConfig.maxDelayDays * 24;
          const dur = intendedEnd - intendedStart;
          for (let delay = 1; delay <= maxDelay; delay++) {
            chosen = findAvailableIncubators(incubators, intendedStart + delay, intendedStart + delay + dur, incubatorsNeeded);
            if (chosen) {
              actualIncubationEnd = intendedStart + delay + dur;
              for (const idx of chosen) reserveIncubatorWindow(incubators[idx], intendedStart + delay, intendedStart + delay + dur);
              break;
            }
          }
          if (!chosen) return { skip: true };
        } else {
          for (const idx of chosen) reserveIncubatorWindow(incubators[idx], intendedStart, intendedEnd);
        }

        incubatorIndex = chosen[0]; // for legacy fields
      }
      
      // Update BSC availability
      bscAvailability[bestBSC] = processEndHour + facilityConfig.cleaningTime;
      
      const suiteIndex = getSuiteFromBSC(bestBSC);
      const suiteName = suiteIndex >= 0 ? suites[suiteIndex].name : 'Unknown';
      
      batchProcesses.push({
        batchId,
        processName: process.name,
        startHour: bestStartTime,
        endHour: processEndHour,
        incubationEndHour: actualIncubationEnd,
        bscIndex: bestBSC,
        suiteIndex,
        suiteName,
        incubatorIndex,
        incubatorType: process.incubatorType,
        mfgPeople: process.mfgPeople,
        qaStaff: process.qaStaff,
        stage: process.stage
      });
      
      batchCompletionHour = Math.max(batchCompletionHour, actualIncubationEnd);
    }
    
    return {
      batchId,
      processes: batchProcesses,
      completionHour: batchCompletionHour
    };
  };

  // Keep the old per-suite scheduling for comparison
  const calculateUnconstrainedCapacityOLD = () => {
    const durationHours = simParams.durationMonths * 30 * 24;
    const durationDays = Math.floor(durationHours / 24);
    
    console.log('\n=== MULTI-PASS PER-SUITE SCHEDULING ===');
    console.log(`Duration: ${durationDays} days (${simParams.durationMonths} months)`);
    
    const suiteResults = suites.map((suite, suiteIdx) => {
      console.log(`\n--- Suite ${suiteIdx + 1}: ${suite.name} ---`);
      
      // Initialize suite-specific tracking
      const { startBSC, endBSC } = getSuiteBSCRange(suiteIdx);
      const bscCount = endBSC - startBSC;
      const bscAvailability = Array(bscCount).fill(0);
      
      // Each suite has its own dedicated incubators
      const suiteIncubatorUsage = {
        'CO2': Array(incubatorConfig.co2CountPerSuite).fill().map(() => ({})),
        'Low Oxygen': Array(incubatorConfig.lowOxygenCountPerSuite).fill().map(() => ({}))
      };
      
      const suiteSchedule = [];
      const suiteMonthlyCapacity = Array(simParams.durationMonths).fill(0);
      
      let globalBatchId = 1;
      
      // MULTI-PASS ALGORITHM - ADAPTIVE TO BSC CAPACITY
      // Dynamically adjust attempt frequency based on available BSCs
      // bscCount already declared above
      
      // With limited BSCs, don't try too frequently - it creates backlogs
      // Rule of thumb: attempt interval = 24 hours / (BSCs / 2)
      // For 2 BSCs: try every 24 hours
      // For 6 BSCs: try every 8 hours
      // For 12 BSCs: try every 4 hours
      const hoursPerAttempt = 1;
      
      console.log(`  Suite has ${bscCount} BSCs, attempting batch every ${hoursPerAttempt} hours`);
      
      let passNumber = 1;
      let batchesAddedInPass = 0;
      let failuresInPass = 0;
      const maxPasses = 10; // Limit passes to prevent infinite loops
      
      do {
        batchesAddedInPass = 0;
        failuresInPass = 0;
        
        // Try to add batches throughout the simulation period
        for (let hour = 0; hour < durationHours; hour += hoursPerAttempt) {
          const day = Math.floor(hour / 24);
          
          // Try to schedule batch starting at this hour
          const batch = scheduleBatchInSuite(globalBatchId, hour, bscAvailability, suiteIncubatorUsage, suiteIdx, false, passNumber, day);
          
          if (batch && batch.completionHour <= durationHours) {
            batchesAddedInPass++;
            suiteSchedule.push(...batch.processes);
            
            const completionMonth = Math.floor(batch.completionHour / (30 * 24));
            if (completionMonth < simParams.durationMonths) {
              suiteMonthlyCapacity[completionMonth]++;
            }
            
            globalBatchId++;
          } else {
            failuresInPass++;
            
            // Debug first few failures in Pass 2
            if (passNumber === 2 && failuresInPass <= 5) {
              console.log(`  Pass ${passNumber}, Day ${day}: Batch failed. BSC availability:`, bscAvailability.map(h => Math.floor(h/24)));
            }
          }
        }
        
        console.log(`Pass ${passNumber}: Added ${batchesAddedInPass} batches, ${failuresInPass} failures`);
        passNumber++;
        
        // Stop early if we're not making progress
        if (passNumber > 2 && batchesAddedInPass === 0 && failuresInPass > 100) {
          console.log(`  Stopping early - suite at capacity`);
          break;
        }
        
        // Continue passes until no batches can be added
      } while (batchesAddedInPass > 0 && passNumber <= maxPasses);
      
      const totalBatches = globalBatchId - 1;
      console.log(`Suite ${suiteIdx + 1} Total: ${totalBatches} batches`);
      
      return {
        suiteName: suite.name,
        schedule: suiteSchedule,
        monthlyCapacity: suiteMonthlyCapacity,
        batchesScheduled: totalBatches
      };
    });
    
    // Combine results from all suites
    const combinedSchedule = suiteResults.flatMap(r => r.schedule);
    const combinedMonthlyCapacity = Array(simParams.durationMonths).fill(0);
    
    suiteResults.forEach(result => {
      result.monthlyCapacity.forEach((count, month) => {
        combinedMonthlyCapacity[month] += count;
      });
    });
    
    const totalBatches = suiteResults.reduce((sum, r) => sum + r.batchesScheduled, 0);
    
    // Calculate staff requirements
    const hourlyMfgNeeded = Array(durationHours).fill(0);
    const hourlyQaNeeded = Array(durationHours).fill(0);
    
    combinedSchedule.forEach(proc => {
      for (let hour = proc.startHour; hour < proc.endHour; hour++) {
        if (hour < durationHours) {
          hourlyMfgNeeded[Math.floor(hour)] += proc.mfgPeople;
          hourlyQaNeeded[Math.floor(hour)] += proc.qaStaff;
        }
      }
    });
    
    const peakMfgStaff = Math.floor(Math.max(...hourlyMfgNeeded));
    const peakQaStaff = Math.max(...hourlyQaNeeded);
    const avgMfgStaff = Math.floor(Math.ceil(hourlyMfgNeeded.reduce((a, b) => a + b, 0) / durationHours));
    const avgQaStaff = Math.floor(Math.ceil(hourlyQaNeeded.reduce((a, b) => a + b, 0) / durationHours));
    
    console.log('\n=== COMBINED RESULTS ===');
    console.log(`Total Batches: ${totalBatches}`);
    console.log(`Monthly Average: ${(totalBatches / simParams.durationMonths).toFixed(0)}`);
    console.log(`Peak MFG Staff: ${Math.ceil(peakMfgStaff)}`);
    console.log(`Peak QA Staff: ${Math.ceil(peakQaStaff)}`);
    console.log('========================\n');
    
    return {
      schedule: combinedSchedule,
      monthlyCapacity: combinedMonthlyCapacity,
      totalCapacity: totalBatches,
      batchesScheduled: totalBatches,
      suiteResults,
      staffRequirements: {
        peakMfgStaff: Math.ceil(peakMfgStaff),
        peakQaStaff: Math.ceil(peakQaStaff),
        avgMfgStaff: avgMfgStaff.toFixed(0),
        avgQaStaff: avgQaStaff.toFixed(0)
      }
    };
  };

  const calculateConstrainedCapacity = () => {
    const schedule = [];
    const durationHours = simParams.durationMonths * 30 * 24;
    const durationDays = simParams.durationMonths * 30;
    const totalBSCs = getTotalBSCs();
    
    console.log('\n=== CONSTRAINED CAPACITY CALCULATION ===');
    console.log(`Duration: ${durationDays} days, ${totalBSCs} total BSCs`);
    
    // Initialize tracking structures PER SUITE
    const suiteTracking = suites.map((suite, idx) => {
      const { startBSC, endBSC } = getSuiteBSCRange(idx);
      return {
        name: suite.name,
        bscCount: endBSC - startBSC,
        bscAvailability: Array(endBSC - startBSC).fill(0),
        startBSC,
        endBSC
      };
    });
    
    // Initialize incubators PER SUITE
    const incubatorTracking = suites.map(() => ({
      'CO2': Array(incubatorConfig.co2CountPerSuite).fill().map(() => ({})),
      'Low Oxygen': Array(incubatorConfig.lowOxygenCountPerSuite).fill().map(() => ({}))
    }));
    
    // Track workforce usage by hour
    const hourlyMfgUsed = Array(durationHours).fill(0);
    const hourlyQaUsed = Array(durationHours).fill(0);
    
    // Calculate available staff per hour
    const mfgAvailablePerHour = workforceConfig.mfgOperators * workforceConfig.mfgAvailability;
    const qaAvailablePerHour = workforceConfig.qaOperators * workforceConfig.qaAvailability;
    
    let batchId = 1;
    let monthlyCapacity = Array(simParams.durationMonths).fill(0);
    
    // REAL-WORLD SCHEDULING: 4 starts per week (Mon-Thu)
    // This means we should try to start 1 batch per working day
    // But we need to distribute across suites properly
    
    console.log('Target: 4 starts per week (Mon-Thu) = 16 batches/month');
    console.log(`MFG Available: ${mfgAvailablePerHour}/hour, QA Available: ${qaAvailablePerHour}/hour`);
    
    // Multi-pass scheduling - try multiple times per day
    for (let pass = 1; pass <= 5; pass++) {
      let batchesInPass = 0;
      
      for (let day = 0; day < durationDays; day++) {
        const dayOfWeek = day % 7;
        const isWorkingDay = dayOfWeek < workforceConfig.workingDaysPerWeek;
        
        // Skip weekends (days 5 and 6)
        if (!isWorkingDay) continue;
        
        // For Mon-Thu (days 0-3), try to schedule batches
        if (dayOfWeek <= 3) { // Monday = 0, Thursday = 3
          // Try to schedule one batch in each suite on this day
          for (let suiteIdx = 0; suiteIdx < suites.length; suiteIdx++) {
            const suite = suiteTracking[suiteIdx];
            const dayStartHour = day * 24;
            
            // Check if we can start a batch in this suite
            const earliestBSC = Math.min(...suite.bscAvailability);
            
            // Don't schedule if BSCs are too far ahead
            if (earliestBSC > dayStartHour + (7 * 24)) continue;
            
            // Try to schedule batch in this specific suite
            const batch = scheduleConstrainedBatchInSuite(
              batchId, 
              dayStartHour,
              suite.bscAvailability,
              incubatorTracking[suiteIdx],
              suiteIdx,
              suiteTracking,
              hourlyMfgUsed,
              hourlyQaUsed,
              mfgAvailablePerHour,
              qaAvailablePerHour,
              durationHours
            );
            
            if (batch && batch.completionHour <= durationHours) {
              // Check workforce constraints
              let workforceOk = true;
              
              for (const proc of batch.processes) {
                for (let hour = proc.startHour; hour < proc.endHour; hour++) {
                  const hourIdx = Math.floor(hour);
                  if (hourIdx >= durationHours) continue;
                  
                  const mfgNeeded = proc.mfgPeople;
                  const qaNeeded = proc.qaStaff;
                  
                  if (hourlyMfgUsed[hourIdx] + mfgNeeded > mfgAvailablePerHour ||
                      hourlyQaUsed[hourIdx] + qaNeeded > qaAvailablePerHour) {
                    workforceOk = false;
                    break;
                  }
                }
                if (!workforceOk) break;
              }
              
              if (workforceOk) {
                // Accept this batch
                schedule.push(...batch.processes);
                
                // Update workforce usage
                for (const proc of batch.processes) {
                  for (let hour = proc.startHour; hour < proc.endHour; hour++) {
                    const hourIdx = Math.floor(hour);
                    if (hourIdx < durationHours) {
                      hourlyMfgUsed[hourIdx] += proc.mfgPeople;
                      hourlyQaUsed[hourIdx] += proc.qaStaff;
                    }
                  }
                }
                
                // Track monthly completion
                const completionMonth = Math.floor(batch.completionHour / (30 * 24));
                if (completionMonth < simParams.durationMonths) {
                  monthlyCapacity[completionMonth]++;
                }
                
                batchesInPass++;
                batchId++;
              }
            }
          }
        }
      }
      
      console.log(`Pass ${pass}: Added ${batchesInPass} batches`);
      if (batchesInPass === 0) break; // No more capacity
    }
    
    const totalBatches = batchId - 1;
    
    // Calculate utilization
    const peakMfgUsed = Math.max(...hourlyMfgUsed);
    const peakQaUsed = Math.max(...hourlyQaUsed);
    const avgMfgUsed = hourlyMfgUsed.reduce((a, b) => a + b, 0) / durationHours;
    const avgQaUsed = hourlyQaUsed.reduce((a, b) => a + b, 0) / durationHours;
    
    console.log('\n=== CONSTRAINED RESULTS ===');
    console.log(`Total Batches: ${totalBatches}`);
    console.log(`Monthly Average: ${(totalBatches / simParams.durationMonths).toFixed(1)}`);
    console.log(`Target was: 16 batches/month`);
    console.log(`Achievement: ${((totalBatches / simParams.durationMonths) / 16 * 100).toFixed(0)}% of target`);
    console.log('============================\n');
    
    return {
      schedule,
      monthlyCapacity,
      totalCapacity: monthlyCapacity.reduce((a, b) => a + b, 0),
      batchesScheduled: totalBatches,
      utilizationMetrics: {
        mfgUtilization: ((avgMfgUsed / mfgAvailablePerHour) * 100).toFixed(0),
        qaUtilization: ((avgQaUsed / qaAvailablePerHour) * 100).toFixed(0),
        peakMfgUsed: Math.ceil(peakMfgUsed),
        peakQaUsed: Math.ceil(peakQaUsed),
        avgBatchesPerMonth: (monthlyCapacity.reduce((a, b) => a + b, 0) / simParams.durationMonths).toFixed(0)
      }
    };
  };

  // Helper function for constrained batch scheduling in a specific suite
  const scheduleConstrainedBatchInSuite = (batchId, startHour, bscAvailability, incubatorUsage, 
                                           suiteIdx, suiteTracking, hourlyMfgUsed, hourlyQaUsed,
                                           mfgAvailablePerHour, qaAvailablePerHour, durationHours) => {
    const batchProcesses = [];
    const maxDelayHours = facilityConfig.maxDelayDays * 24;
    
    // Check if BSCs in this suite are available within reasonable time
    const earliestBSC = Math.min(...bscAvailability);
    if (earliestBSC > startHour + maxDelayHours) {
      return null;
    }
    
    // Schedule Stage 1 processes
    const stage1Processes = processTable.filter(p => p.stage === 1);
    let lastStage1IncubationEnd = startHour;
    
    for (const process of stage1Processes) {
      const intendedStart = startHour + (process.dayOffset * 24);
      
      // Find available BSC in this suite
      let bestBSC = -1;
      let bestStartTime = Infinity;
      
      for (let i = 0; i < bscAvailability.length; i++) {
        if (bscAvailability[i] <= intendedStart) {
          bestBSC = i;
          bestStartTime = intendedStart;
          break;
        } else if (bscAvailability[i] < bestStartTime) {
          bestBSC = i;
          bestStartTime = bscAvailability[i];
        }
      }
      
      if (bestBSC === -1 || bestStartTime > intendedStart + maxDelayHours) {
        return null;
      }
      
      const processEndHour = bestStartTime + process.hours;
      const incubationEndHour = processEndHour + process.incubationDuration;
      
      // Check incubator availability in this suite
      let incubatorIndex = -1;
      let actualIncubationEnd = incubationEndHour;
      
      if (process.incubatorType !== '-') {
        const incubators = incubatorUsage[process.incubatorType];
        
        // Find available incubator
        for (let i = 0; i < incubators.length; i++) {
          let available = true;
          for (let hour = processEndHour; hour < incubationEndHour; hour++) {
            if (incubators[i][hour] && incubators[i][hour] >= incubatorConfig.patientsPerIncubator) {
              available = false;
              break;
            }
          }
          
          if (available) {
            incubatorIndex = i;
            for (let hour = processEndHour; hour < incubationEndHour; hour++) {
              incubators[i][hour] = (incubators[i][hour] || 0) + 1;
            }
            break;
          }
        }
        
        // If no immediate availability, queue for next available
        if (incubatorIndex === -1) {
          // Find next available incubator slot
          let earliestAvailable = Infinity;
          let bestIncubator = -1;
          
          for (let i = 0; i < incubators.length; i++) {
            for (let searchStart = processEndHour; searchStart < processEndHour + 720; searchStart++) {
              let canFit = true;
              const searchEnd = searchStart + process.incubationDuration;
              
              for (let h = searchStart; h < searchEnd; h++) {
                if (incubators[i][h] && incubators[i][h] >= incubatorConfig.patientsPerIncubator) {
                  canFit = false;
                  break;
                }
              }
              
              if (canFit && searchStart < earliestAvailable) {
                earliestAvailable = searchStart;
                bestIncubator = i;
                actualIncubationEnd = searchStart + process.incubationDuration;
                break;
              }
            }
          }
          
          if (bestIncubator !== -1) {
            incubatorIndex = bestIncubator;
            for (let h = earliestAvailable; h < actualIncubationEnd; h++) {
              incubators[bestIncubator][h] = (incubators[bestIncubator][h] || 0) + 1;
            }
          } else {
            return null;
          }
        }
      }
      
      // Update BSC availability - only for process time + cleaning
      bscAvailability[bestBSC] = processEndHour + facilityConfig.cleaningTime;
      
      // Get the global BSC index
      const suite = suiteTracking[suiteIdx];
      const globalBscIndex = suite.startBSC + bestBSC;
      
      batchProcesses.push({
        batchId,
        processName: process.name,
        startHour: bestStartTime,
        endHour: processEndHour,
        incubationEndHour: actualIncubationEnd,
        bscIndex: globalBscIndex,
        suiteIndex: suiteIdx,
        suiteName: suites[suiteIdx].name,
        incubatorIndex,
        incubatorType: process.incubatorType,
        mfgPeople: process.mfgPeople,
        qaStaff: process.qaStaff,
        stage: process.stage
      });
      
      lastStage1IncubationEnd = Math.max(lastStage1IncubationEnd, actualIncubationEnd);
    }
    
    // Schedule Stage 2 processes
    const stage2Start = lastStage1IncubationEnd + (facilityConfig.stageGapDays * 24);
    const stage2Processes = processTable.filter(p => p.stage === 2);
    let batchCompletionHour = stage2Start;
    
    for (const process of stage2Processes) {
      const intendedStart = stage2Start + (process.dayOffset * 24);
      
      // Find available BSC in this suite
      let bestBSC = -1;
      let bestStartTime = Infinity;
      
      for (let i = 0; i < bscAvailability.length; i++) {
        if (bscAvailability[i] <= intendedStart) {
          bestBSC = i;
          bestStartTime = intendedStart;
          break;
        } else if (bscAvailability[i] < bestStartTime) {
          bestBSC = i;
          bestStartTime = bscAvailability[i];
        }
      }
      
      if (bestBSC === -1 || bestStartTime > intendedStart + maxDelayHours) {
        return null;
      }
      
      const processEndHour = bestStartTime + process.hours;
      const incubationEndHour = processEndHour + process.incubationDuration;
      
      // Handle incubators (same logic as Stage 1)
let incubatorIndex = -1;
let actualIncubationEnd = incubationEndHour;

if (process.incubatorType !== '-') {
  const incType = process.incubatorType;
  const incubators = incubatorUsage[incType];

  const vesselType = process.vesselSize ?? '-';
  const vesselQty  = Number(process.vesselQty ?? 1);

  const capacityPerInc   = getIncubatorCapacityForVessel(incubatorConfig, incType, vesselType);
  const incubatorsNeeded = Math.max(1, Math.ceil(vesselQty / Math.max(1, capacityPerInc)));

  const intendedStart = processEndHour;
  const intendedEnd   = incubationEndHour;

  let chosen = findAvailableIncubators(incubators, intendedStart, intendedEnd, incubatorsNeeded);

  if (!chosen) {
    const maxDelay = facilityConfig.maxDelayDays * 24;
    const dur = intendedEnd - intendedStart;
    for (let delay = 1; delay <= maxDelay; delay++) {
      chosen = findAvailableIncubators(incubators, intendedStart + delay, intendedStart + delay + dur, incubatorsNeeded);
      if (chosen) {
        actualIncubationEnd = intendedStart + delay + dur;
        for (const idx of chosen) reserveIncubatorWindow(incubators[idx], intendedStart + delay, intendedStart + delay + dur);
        break;
      }
    }
    if (!chosen) return { skip: true };
  } else {
    for (const idx of chosen) reserveIncubatorWindow(incubators[idx], intendedStart, intendedEnd);
  }

  incubatorIndex = chosen[0]; // for legacy fields
}
      
      // Update BSC availability
      bscAvailability[bestBSC] = processEndHour + facilityConfig.cleaningTime;
      
      const suite = suiteTracking[suiteIdx];
      const globalBscIndex = suite.startBSC + bestBSC;
      
      batchProcesses.push({
        batchId,
        processName: process.name,
        startHour: bestStartTime,
        endHour: processEndHour,
        incubationEndHour: actualIncubationEnd,
        bscIndex: globalBscIndex,
        suiteIndex: suiteIdx,
        suiteName: suites[suiteIdx].name,
        incubatorIndex,
        incubatorType: process.incubatorType,
        mfgPeople: process.mfgPeople,
        qaStaff: process.qaStaff,
        stage: process.stage
      });
      
      batchCompletionHour = Math.max(batchCompletionHour, actualIncubationEnd);
    }
    
    return {
      batchId,
      processes: batchProcesses,
      completionHour: batchCompletionHour
    };
  };

  const scheduleBatchInSuite = (batchId, startHour, bscAvailability, incubatorUsage, suiteIdx, constrained = false, passNumber = 1, day = 0) => {
    const batchProcesses = [];
    
    // CRITICAL FIX: Check if BSCs are available within reasonable timeframe
    // If all BSCs are booked more than 30 days out, don't even try
    const earliestBSC = Math.min(...bscAvailability);
    const maxDelayHours = facilityConfig.maxDelayDays * 24;
    
    if (earliestBSC > startHour + maxDelayHours) {
      // BSCs are booked too far in advance, skip this attempt
      return null;
    }
    
    const shouldDebug = passNumber === 2 && day <= 5;
    
    // Schedule Stage 1 processes
    const stage1Processes = processTable.filter(p => p.stage === 1);
    let lastStage1IncubationEnd = startHour;
    
    // The batch "wants" to start at startHour
    const batchIntendedStart = startHour;
    
    for (const process of stage1Processes) {
      // Each process has its intended start time based on the batch start + offset
      const intendedProcessStart = batchIntendedStart + (process.dayOffset * 24);
      
      // Try to schedule this specific process
      // It will find ANY available BSC at or near its intended time
      const result = scheduleProcessInSuite(batchId, process, intendedProcessStart, bscAvailability, incubatorUsage, suiteIdx);
      
      if (!result) {
        if (shouldDebug) {
          console.log(`    Day ${day}: Failed on Stage 1 process ${process.name} at intended hour ${intendedProcessStart}`);
        }
        return null; // Batch failed
      }
      
      // Check if this process got delayed too much
      if (result.startHour > intendedProcessStart + maxDelayHours) {
        if (shouldDebug) {
          console.log(`    Day ${day}: Process ${process.name} delayed too much (${Math.floor((result.startHour - intendedProcessStart) / 24)} days)`);
        }
        return null; // Excessive delay
      }
      
      batchProcesses.push(result);
      lastStage1IncubationEnd = Math.max(lastStage1IncubationEnd, result.incubationEndHour);
    }
    
    // Stage 2 scheduling - with gap but prevent cascading delays
    // CRITICAL FIX: Don't let incubation delays cascade infinitely
    // Stage 2 should start based on when Stage 1 WORK completed, plus gap
    // Not when incubation ended (which could be delayed)
    
    // Find when the last Stage 1 PROCESS ended (not incubation)
    let lastStage1ProcessEnd = startHour;
    for (const proc of batchProcesses) {
      if (proc.stage === 1) {
        lastStage1ProcessEnd = Math.max(lastStage1ProcessEnd, proc.endHour);
      }
    }
    
    // Stage 2 starts after the gap from last Stage 1 process work
    // This prevents incubation delays from cascading
    const stage2Start = lastStage1ProcessEnd + (facilityConfig.stageGapDays * 24);
    const stage2Processes = processTable.filter(p => p.stage === 2);
    let batchCompletionHour = stage2Start;
    
    for (const process of stage2Processes) {
      // Stage 2 processes also independently find BSCs
      const intendedProcessStart = stage2Start + (process.dayOffset * 24);
      
      const result = scheduleProcessInSuite(batchId, process, intendedProcessStart, bscAvailability, incubatorUsage, suiteIdx);
      
      if (!result) {
        if (shouldDebug) {
          console.log(`    Day ${day}: Failed on Stage 2 process ${process.name} at hour ${intendedProcessStart}`);
        }
        return null;
      }
      
      // Check for excessive delay
      if (result.startHour > intendedProcessStart + maxDelayHours) {
        if (shouldDebug) {
          console.log(`    Day ${day}: Stage 2 process ${process.name} delayed too much`);
        }
        return null;
      }
      
      batchProcesses.push(result);
      batchCompletionHour = Math.max(batchCompletionHour, result.incubationEndHour);
    }
    
    return {
      batchId,
      processes: batchProcesses,
      completionHour: batchCompletionHour
    };
  };

  const scheduleProcessInSuite = (batchId, process, requestedStartHour, bscAvailability, incubatorUsage, suiteIdx) => {
    // Find available BSC within this suite
    let bscIndex = -1;
    let actualStartHour = requestedStartHour;
    
    for (let i = 0; i < bscAvailability.length; i++) {
      if (bscAvailability[i] <= requestedStartHour) {
        bscIndex = i;
        break;
      }
    }
    
    if (bscIndex === -1) {
      // Find earliest available BSC
      const earliestAvailable = Math.min(...bscAvailability);
      if (earliestAvailable === Infinity) return null;
      
      actualStartHour = earliestAvailable;
      bscIndex = bscAvailability.indexOf(earliestAvailable);
    }
    
    const processEndHour = actualStartHour + process.hours;
    const incubationEndHour = processEndHour + process.incubationDuration;
    
    // Check incubator availability in THIS SUITE
    let incubatorIndex = -1;
    let actualIncubationStartHour = processEndHour;
    let actualIncubationEndHour = incubationEndHour;
    
    if (process.incubatorType !== '-') {
      const incubators = incubatorUsage[process.incubatorType];
      const batchesPerIncubator = incubatorConfig.patientsPerIncubator;
      
      // Try to find available incubator at requested time
      for (let i = 0; i < incubators.length; i++) {
        let available = true;
        for (let hour = processEndHour; hour < incubationEndHour; hour++) {
          if (incubators[i][hour] && incubators[i][hour] >= batchesPerIncubator) {
            available = false;
            break;
          }
        }
        
        if (available) {
          incubatorIndex = i;
          for (let hour = processEndHour; hour < incubationEndHour; hour++) {
            incubators[i][hour] = (incubators[i][hour] || 0) + 1;
          }
          break;
        }
      }
      
      // If no incubator available immediately, find the next available one
      // BSC work completes on time, but incubation waits for available incubator
      if (incubatorIndex === -1) {
        let earliestAvailableStart = Infinity;
        let bestIncubatorIdx = -1;
        
        // Search each incubator to find when it will next be available
        for (let i = 0; i < incubators.length; i++) {
          // Start searching from when the BSC work completes
          let searchStart = processEndHour;
          
          // Look forward up to 30 days to find an available window
          const maxSearchHours = 720;
          
          for (let startHour = searchStart; startHour < processEndHour + maxSearchHours; startHour++) {
            let canFit = true;
            const endHour = startHour + process.incubationDuration;
            
            // Check if this incubator is free for the entire incubation duration
            for (let hour = startHour; hour < endHour; hour++) {
              if (incubators[i][hour] && incubators[i][hour] >= batchesPerIncubator) {
                canFit = false;
                break;
              }
            }
            
            if (canFit) {
              // Found a free slot in this incubator
              if (startHour < earliestAvailableStart) {
                earliestAvailableStart = startHour;
                bestIncubatorIdx = i;
              }
              break; // Move to next incubator
            }
          }
        }
        
        // If we found an available slot (even if delayed), use it
        if (bestIncubatorIdx !== -1 && earliestAvailableStart < Infinity) {
          incubatorIndex = bestIncubatorIdx;
          actualIncubationStartHour = earliestAvailableStart;
          actualIncubationEndHour = actualIncubationStartHour + process.incubationDuration;
          
          // Reserve this incubator for the delayed incubation period
          for (let hour = actualIncubationStartHour; hour < actualIncubationEndHour; hour++) {
            incubators[bestIncubatorIdx][hour] = (incubators[bestIncubatorIdx][hour] || 0) + 1;
          }
        } else {
          // Only fail if we can't find any incubator slot within 30 days
          return null;
        }
      }
    }
    
    // CRITICAL FIX: BSC availability is ONLY based on process time + cleaning
    // BSC is freed after active work, not when incubation starts/ends
    bscAvailability[bscIndex] = processEndHour + facilityConfig.cleaningTime;
    
    const { startBSC } = getSuiteBSCRange(suiteIdx);
    
    return {
      batchId,
      processName: process.name,
      startHour: actualStartHour,
      endHour: processEndHour,
      incubationEndHour: actualIncubationEndHour, // Use actual incubation end (may be delayed)
      bscIndex: startBSC + bscIndex, // Global BSC index
      suiteIndex: suiteIdx,
      suiteName: suites[suiteIdx].name,
      incubatorIndex,
      incubatorType: process.incubatorType,
      mfgPeople: process.mfgPeople,
      qaStaff: process.qaStaff,
      stage: process.stage
    };
  };

  const scheduleBatch = (batchId, startHour, bscAvailability, incubatorUsage, constrained = false, workforceAvailable = null) => {
    const batchProcesses = [];
    let failed = false;
    let failureReason = '';
    
    // FIXED: Find best suite for Stage 1 based on earliest available BSC in each suite
    let stage1Suite = -1;
    let earliestStage1Start = Infinity;
    
    for (let suiteIdx = 0; suiteIdx < suites.length; suiteIdx++) {
      const { startBSC, endBSC } = getSuiteBSCRange(suiteIdx);
      const suiteEarliestBSC = Math.min(...bscAvailability.slice(startBSC, endBSC));
      
      if (suiteEarliestBSC < earliestStage1Start) {
        earliestStage1Start = suiteEarliestBSC;
        stage1Suite = suiteIdx;
      }
    }
    
    if (stage1Suite === -1) {
      if (batchId <= 55) console.log(`Batch ${batchId} at hour ${startHour}: No suite available for Stage 1`);
      return null;
    }
    
    // CRITICAL FIX: Track when batch ACTUALLY starts (may be delayed from requested startHour)
    const actualBatchStart = Math.max(startHour, earliestStage1Start);
    
    // CRITICAL FIX: Add maximum delay threshold check
    const maxDelayHours = facilityConfig.maxDelayDays * 24;
    if (actualBatchStart > startHour + maxDelayHours) {
      if (batchId <= 55) {
        console.log(`Batch ${batchId} at hour ${startHour}: Would delay ${Math.floor((actualBatchStart - startHour) / 24)} days - exceeds ${facilityConfig.maxDelayDays} day max`);
      }
      return null; // Fail the batch instead of scheduling with excessive delay
    }
    
    // Stage 1 processes - schedule them independently based on day offsets
    const stage1Processes = processTable.filter(p => p.stage === 1);
    let lastProcessEndHour = actualBatchStart;
    
    for (const process of stage1Processes) {
      // Each process schedules at actualBatchStart + its day offset
      // If it gets delayed, that's fine - it doesn't shift subsequent processes
      const intendedProcessStart = actualBatchStart + (process.dayOffset * 24);
      
      const result = scheduleProcess(batchId, process, intendedProcessStart, bscAvailability, incubatorUsage, constrained, workforceAvailable, stage1Suite);
      
      if (!result) {
        failed = true;
        failureReason = `Stage 1 - ${process.name}`;
        if (batchId <= 55) console.log(`Batch ${batchId} at hour ${startHour}: Failed on ${failureReason}`);
        break;
      }
      
      batchProcesses.push(result);
      lastProcessEndHour = Math.max(lastProcessEndHour, result.incubationEndHour);
    }
    
    if (failed) return null;
    
    // Gap between stages
    const stage2Start = lastProcessEndHour + (facilityConfig.stageGapDays * 24);
    
    // FIXED: Find best suite for Stage 2
    let stage2Suite = -1;
    let earliestStage2Start = Infinity;
    
    for (let suiteIdx = 0; suiteIdx < suites.length; suiteIdx++) {
      const { startBSC, endBSC } = getSuiteBSCRange(suiteIdx);
      const suiteEarliestBSC = Math.min(...bscAvailability.slice(startBSC, endBSC));
      
      if (suiteEarliestBSC < earliestStage2Start) {
        earliestStage2Start = suiteEarliestBSC;
        stage2Suite = suiteIdx;
      }
    }
    
    if (stage2Suite === -1) {
      if (batchId <= 55) console.log(`Batch ${batchId} at hour ${startHour}: No suite available for Stage 2`);
      return null;
    }
    
    // CRITICAL: Track actual Stage 2 start (may be delayed)
    const actualStage2Start = Math.max(stage2Start, earliestStage2Start);
    
    // CRITICAL FIX: Check if Stage 2 delay exceeds threshold
    if (actualStage2Start > stage2Start + maxDelayHours) {
      if (batchId <= 55) {
        console.log(`Batch ${batchId} at hour ${startHour}: Stage 2 would delay ${Math.floor((actualStage2Start - stage2Start) / 24)} days - exceeds ${facilityConfig.maxDelayDays} day max`);
      }
      return null; // Fail the batch instead of scheduling with excessive delay
    }
    
    // Stage 2 processes - schedule independently
    const stage2Processes = processTable.filter(p => p.stage === 2);
    
    for (const process of stage2Processes) {
      const intendedProcessStart = actualStage2Start + (process.dayOffset * 24);
      
      const result = scheduleProcess(batchId, process, intendedProcessStart, bscAvailability, incubatorUsage, constrained, workforceAvailable, stage2Suite);
      
      if (!result) {
        failed = true;
        failureReason = `Stage 2 - ${process.name}`;
        if (batchId <= 55) console.log(`Batch ${batchId} at hour ${startHour}: Failed on ${failureReason}`);
        break;
      }
      
      batchProcesses.push(result);
      lastProcessEndHour = Math.max(lastProcessEndHour, result.incubationEndHour);
    }
    
    if (failed) return null;
    
    return {
      batchId,
      processes: batchProcesses,
      completionHour: lastProcessEndHour
    };
  };

  const scheduleProcess = (batchId, process, requestedStartHour, bscAvailability, incubatorUsage, constrained, workforceAvailable, assignedSuite) => {
    // FIXED: Get BSC range for the assigned suite
    const { startBSC, endBSC } = getSuiteBSCRange(assignedSuite);
    
    // Find available BSC within the assigned suite only
    let bscIndex = -1;
    let actualStartHour = requestedStartHour;
    
    // FIXED: Only search within the suite's BSC range
    for (let i = startBSC; i < endBSC; i++) {
      if (bscAvailability[i] <= requestedStartHour) {
        bscIndex = i;
        break;
      }
    }
    
    if (bscIndex === -1) {
      // FIXED: Find earliest available BSC within the suite
      const suiteBSCAvailability = bscAvailability.slice(startBSC, endBSC);
      const earliestAvailable = Math.min(...suiteBSCAvailability);
      if (earliestAvailable === Infinity) return null;
      
      actualStartHour = earliestAvailable;
      bscIndex = startBSC + suiteBSCAvailability.indexOf(earliestAvailable);
    }
    
    // Check workforce availability if constrained
    if (constrained && workforceAvailable) {
      const dayIndex = Math.floor(actualStartHour / 24);
      const hourInDay = actualStartHour % 24;
      
      // Simple workforce check - in full implementation would track detailed shifts
      const mfgAvailable = workforceConfig.mfgOperators * workforceConfig.mfgAvailability;
      const qaAvailable = workforceConfig.qaOperators * workforceConfig.qaAvailability;
      
      if (mfgAvailable < process.mfgPeople || qaAvailable < process.qaStaff) {
        return null; // Cannot schedule due to workforce constraints
      }
    }
    
    const processEndHour = actualStartHour + process.hours;
    const incubationEndHour = processEndHour + process.incubationDuration;
    
    // Check incubator availability
    let incubatorIndex = -1;
    let actualIncubationStartHour = processEndHour; // When incubation actually starts
    let actualIncubationEndHour = incubationEndHour;
    
    if (process.incubatorType !== '-') {
      const incubators = incubatorUsage[process.incubatorType];
      const batchesPerIncubator = incubatorConfig.patientsPerIncubator;
      
      // First, try to find an incubator available at the process end time
      for (let i = 0; i < incubators.length; i++) {
        let available = true;
        for (let hour = processEndHour; hour < incubationEndHour; hour++) {
          if (incubators[i][hour] && incubators[i][hour] >= batchesPerIncubator) {
            available = false;
            break;
          }
        }
        
        if (available) {
          incubatorIndex = i;
          // Reserve this incubator for the incubation period
          for (let hour = processEndHour; hour < incubationEndHour; hour++) {
            incubators[i][hour] = (incubators[i][hour] || 0) + 1;
          }
          break;
        }
      }
      
      // CRITICAL FIX: If no incubator available immediately, find the NEXT available one
      // The BSC work completes on schedule, but incubation waits for an available incubator
      if (incubatorIndex === -1) {
        let earliestAvailableStart = Infinity;
        let bestIncubatorIdx = -1;
        
        // Search each incubator to find when it will next be available
        for (let i = 0; i < incubators.length; i++) {
          // Start searching from when the BSC work completes
          let searchStart = processEndHour;
          let foundSlot = false;
          
          // Look forward up to 30 days (720 hours) to find an available window
          const maxSearchHours = 720;
          
          for (let startHour = searchStart; startHour < processEndHour + maxSearchHours; startHour++) {
            let canFit = true;
            const endHour = startHour + process.incubationDuration;
            
            // Check if this incubator is free for the entire incubation duration
            for (let hour = startHour; hour < endHour; hour++) {
              if (incubators[i][hour] && incubators[i][hour] >= batchesPerIncubator) {
                canFit = false;
                break;
              }
            }
            
            if (canFit) {
              // Found a free slot in this incubator
              if (startHour < earliestAvailableStart) {
                earliestAvailableStart = startHour;
                bestIncubatorIdx = i;
              }
              foundSlot = true;
              break; // Move to next incubator
            }
          }
        }
        
        // If we found an available slot (even if delayed), use it
        if (bestIncubatorIdx !== -1 && earliestAvailableStart < Infinity) {
          incubatorIndex = bestIncubatorIdx;
          actualIncubationStartHour = earliestAvailableStart;
          actualIncubationEndHour = actualIncubationStartHour + process.incubationDuration;
          
          // Reserve this incubator for the delayed incubation period
          for (let hour = actualIncubationStartHour; hour < actualIncubationEndHour; hour++) {
            incubators[bestIncubatorIdx][hour] = (incubators[bestIncubatorIdx][hour] || 0) + 1;
          }
        } else {
          // Only fail if we truly can't find any incubator slot within 30 days
          // This should rarely happen with proper capacity
          return null;
        }
      }
    }
    
    // CRITICAL FIX: BSC availability is ONLY based on process time + cleaning
    // The BSC is freed after the active work is done, NOT when incubation starts/ends
    bscAvailability[bscIndex] = processEndHour + facilityConfig.cleaningTime;
    
    return {
      batchId,
      processName: process.name,
      startHour: actualStartHour,
      endHour: processEndHour,
      incubationEndHour: actualIncubationEndHour, // Use actual incubation end (may be delayed)
      bscIndex,
      suiteIndex: assignedSuite, // NEW: Track which suite was used
      suiteName: suites[assignedSuite].name, // NEW: Track suite name
      incubatorIndex,
      incubatorType: process.incubatorType,
      mfgPeople: process.mfgPeople,
      qaStaff: process.qaStaff,
      stage: process.stage
    };
  };

  const runCalculation = () => {
    setIsCalculating(true);
    
    setTimeout(() => {
      let results;
      if (activeTab === 'unconstrained') {
        results = calculateUnconstrainedCapacity();
      } else if (activeTab === 'constrained') {
        results = calculateConstrainedCapacity();
      }
      
      setCalculationResults(results);
      setIsCalculating(false);
    }, 100);
  };

  const exportToCSV = () => {
    if (!calculationResults || !calculationResults.schedule) return;
    
    // Generate timestamp for filename
    const timestamp = new Date().toISOString().split('T')[0];
    const mode = activeTab;
    
    // CSV Headers
    const headers = [
      'Batch ID',
      'Process',
      'Stage',
      'Start Hour',
      'End Hour',
      'Start Day',
      'End Day',
      'Incubation End Hour',
      'BSC Index',
      'Suite Assignment',
      'Incubator Index',
      'Incubator Type',
      'MFG People',
      'QA Staff'
    ];
    
    // Calculate suite assignment based on BSC index
    const getSuiteAssignment = (bscIndex) => {
      let cumulativeBSCs = 0;
      for (let i = 0; i < suites.length; i++) {
        const suiteBSCs = suites[i].rooms * suites[i].bscsPerRoom;
        if (bscIndex < cumulativeBSCs + suiteBSCs) {
          return suites[i].name;
        }
        cumulativeBSCs += suiteBSCs;
      }
      return 'Unknown';
    };
    
    // CSV Rows
    const rows = calculationResults.schedule.map(proc => [
      proc.batchId,
      proc.processName,
      proc.stage,
      proc.startHour,
      proc.endHour,
      Math.floor(proc.startHour / 24),
      Math.floor(proc.endHour / 24),
      proc.incubationEndHour || 'N/A',
      `BSC-${proc.bscIndex + 1}`,
      proc.suiteName || getSuiteAssignment(proc.bscIndex), // Use tracked suite name
      proc.incubatorIndex !== -1 ? `${proc.incubatorType}-${proc.incubatorIndex + 1}` : 'N/A',
      proc.incubatorType,
      proc.mfgPeople,
      proc.qaStaff
    ]);
    
    // Create CSV content
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => {
        // Escape cells that contain commas
        if (typeof cell === 'string' && cell.includes(',')) {
          return `"${cell}"`;
        }
        return cell;
      }).join(','))
    ].join('\n');
    
    // Create and trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `capacity-schedule-${mode}-${timestamp}.csv`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportSummaryCSV = () => {
    if (!calculationResults) return;
    
    const timestamp = new Date().toISOString().split('T')[0];
    const mode = activeTab;
    
    // Summary data
    const summaryRows = [
      ['Capacity Planning Summary'],
      ['Mode', mode === 'unconstrained' ? 'Unconstrained Capacity' : 'Constrained Capacity'],
      ['Generated Date', new Date().toISOString()],
      [''],
      ['CAPACITY RESULTS'],
      ['Total Capacity (batches)', calculationResults.totalCapacity],
      ['Duration (months)', simParams.durationMonths],
      ['Average per Month', (calculationResults.totalCapacity / simParams.durationMonths).toFixed(2)],
      ['Batches Scheduled', calculationResults.batchesScheduled],
      [''],
      ['MONTHLY BREAKDOWN'],
      ['Month', 'Batches'],
      ...calculationResults.monthlyCapacity.map((capacity, idx) => [idx + 1, capacity]),
      [''],
      ['FACILITY CONFIGURATION'],
      ['Total Suites', suites.length],
      ['Total Rooms', getTotalRooms()],
      ['Total BSCs', getTotalBSCs()],
      ['Maximum Batch Delay (days)', facilityConfig.maxDelayDays],
      [''],
      ['SUITE DETAILS'],
      ['Suite Name', 'Rooms', 'BSCs per Room', 'Total BSCs'],
      ...suites.map(suite => [suite.name, suite.rooms, suite.bscsPerRoom, suite.rooms * suite.bscsPerRoom]),
      [''],
      ['INCUBATOR CONFIGURATION'],
      ['CO2 Incubators per Suite', incubatorConfig.co2CountPerSuite],
      ['Low Oxygen Incubators per Suite', incubatorConfig.lowOxygenCountPerSuite],
      ['Total CO2 Incubators', incubatorConfig.co2CountPerSuite * suites.length],
      ['Total Low Oxygen Incubators', incubatorConfig.lowOxygenCountPerSuite * suites.length],
      ['Patients per Incubator', incubatorConfig.patientsPerIncubator]
    ];
    
    // Add utilization metrics if available (constrained mode)
    if (calculationResults.utilizationMetrics) {
      summaryRows.push(
        [''],
        ['UTILIZATION METRICS'],
        ['MFG Utilization (%)', calculationResults.utilizationMetrics.mfgUtilization],
        ['QA Utilization (%)', calculationResults.utilizationMetrics.qaUtilization],
        ['Avg Batches per Month', calculationResults.utilizationMetrics.avgBatchesPerMonth]
      );
    }
    
    const csvContent = summaryRows.map(row => row.join(',')).join('\n');
    
    // Create and trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `capacity-summary-${mode}-${timestamp}.csv`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="w-full min-h-screen bg-gray-100">
      {/* Tableau-style Header */}
      <div className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-full px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded flex items-center justify-center">
                <Package className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold text-gray-900">
                  ProKidney Capacity Planner
                </h1>
                <p className="text-sm text-gray-500">
                  Advanced Capacity Modeling and Scenario Analysis
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <button className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50 transition-colors">
                Help
              </button>
            </div>
          </div>
        </div>

        {/* Tab Navigation - Tableau Style */}
        <div className="px-6">
          <div className="flex space-x-1 border-b border-gray-200">
            <button
              onClick={() => setActiveTab('unconstrained')}
              className={`px-6 py-3 text-sm font-medium transition-all relative ${
                activeTab === 'unconstrained'
                  ? 'text-blue-600 bg-white'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center space-x-2">
                <Calendar className="w-4 h-4" />
                <div className="flex flex-col leading-tight">
                  <span>Unconstrained Capacity</span>
                  <span className="text-xs text-gray-500">Area & Equipment Only</span>
                </div>
              </div>
              {activeTab === 'unconstrained' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
              )}
            </button>
            <button
              onClick={() => setActiveTab('constrained')}
              className={`px-6 py-3 text-sm font-medium transition-all relative ${
                activeTab === 'constrained'
                  ? 'text-blue-600 bg-white'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center space-x-2">
                <Users className="w-4 h-4" />
                <div className="flex flex-col leading-tight">
                  <span>Constrained Capacity</span>
                  <span className="text-xs text-gray-500">Staff, Schedule, Equipment & Area</span>
                </div>
              </div>
              {activeTab === 'constrained' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
              )}
            </button>
            <button
              onClick={() => setActiveTab('cogs')}
              className={`px-6 py-3 text-sm font-medium transition-all relative ${
                activeTab === 'cogs'
                  ? 'text-blue-600 bg-white'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center space-x-2">
                <Settings className="w-4 h-4" />
                <span>COGS Analysis</span>
              </div>
              {activeTab === 'cogs' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-full p-6">
        {/* Two Column Layout: Sidebar + Main Content */}
        <div className="flex gap-6">
          {/* Left Sidebar - Configuration Panel */}
          <div className="w-80 flex-shrink-0 space-y-4">
            {/* Suite Configuration */}
            <div className="bg-white rounded shadow border border-gray-200">
              <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
                <h3 className="text-sm font-semibold text-gray-900 flex items-center">
                  <Settings className="w-4 h-4 mr-2 text-gray-600" />
                  Suite Configuration
                </h3>
              </div>
              <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
                {suites.map((suite) => (
                  <div key={suite.id} className="border border-gray-200 rounded p-3 bg-gray-50 hover:bg-gray-100 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <input
                        type="text"
                        value={suite.name}
                        onChange={(e) => updateSuite(suite.id, 'name', e.target.value)}
                        className="text-sm font-medium px-2 py-1 border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 bg-white"
                      />
                      {suites.length > 1 && (
                        <button
                          onClick={() => removeSuite(suite.id)}
                          className="text-red-600 hover:text-red-800 text-xs font-medium"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Rooms</label>
                        <input
                          type="number"
                          min="1"
                          value={suite.rooms}
                          onChange={(e) => updateSuite(suite.id, 'rooms', parseInt(e.target.value))}
                          className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">BSCs/Room</label>
                        <input
                          type="number"
                          min="1"
                          value={suite.bscsPerRoom}
                          onChange={(e) => updateSuite(suite.id, 'bscsPerRoom', parseInt(e.target.value))}
                          className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                    </div>
                    <div className="mt-2 text-xs text-gray-600">
                      Total BSCs: <span className="font-semibold text-blue-600">{suite.rooms * suite.bscsPerRoom}</span>
                    </div>
                  </div>
                ))}
                
                <button
                  onClick={addSuite}
                  className="w-full px-3 py-2 border-2 border-dashed border-gray-300 rounded text-sm font-medium text-gray-600 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                >
                  + Add Suite
                </button>
                
                <div className="pt-3 border-t border-gray-200 space-y-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Cleaning Time (hours)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={facilityConfig.cleaningTime}
                      onChange={(e) => setFacilityConfig({ ...facilityConfig, cleaningTime: parseFloat(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <label className="block text-xs font-medium text-gray-600 mt-2">
                    BSC Downtime (%)
                  </label>
                  <input
                    type="number"
                    value={facilityConfig.bscDowntimePct}
                    onChange={(e) =>
                      setFacilityConfig({
                        ...facilityConfig,
                        bscDowntimePct: Number(e.target.value),
                      })
                    }
                    className="w-full p-1 border rounded text-sm"
                  />
                  <p className="text-[10px] text-gray-400">Percent of Time BSC or Room Unavailable</p>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Stage Gap (days)</label>
                    <input
                      type="number"
                      min="0"
                      value={facilityConfig.stageGapDays}
                      onChange={(e) => setFacilityConfig({ ...facilityConfig, stageGapDays: parseInt(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Max Batch Delay (days)</label>
                    <input
                      type="number"
                      min="1"
                      value={facilityConfig.maxDelayDays}
                      onChange={(e) => setFacilityConfig({ ...facilityConfig, maxDelayDays: parseInt(e.target.value) || 30 })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                    <p className="text-xs text-gray-500 mt-0.5">Batches exceeding this delay are skipped</p>
                  </div>
                  <div className="pt-2 bg-blue-50 rounded p-3 border border-blue-100">
                    <p className="text-xs font-semibold text-gray-900 mb-1">Facility Totals</p>
                    <div className="space-y-0.5 text-xs text-gray-700">
                      <div className="flex justify-between">
                        <span>Suites:</span>
                        <span className="font-semibold text-blue-700">{suites.length}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Total Rooms:</span>
                        <span className="font-semibold text-blue-700">{getTotalRooms()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Total BSCs:</span>
                        <span className="font-semibold text-blue-700">{getTotalBSCs()}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Incubator Configuration */}
            <div className="bg-white rounded shadow border border-gray-200">
              <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
                <h3 className="text-sm font-semibold text-gray-900">Incubator Setup</h3>
              </div>
              <div className="p-4 space-y-3">
                <div className="bg-blue-50 border border-blue-200 rounded p-2 mb-3">
                  <p className="text-xs text-blue-900">
                    <strong>Per-Suite Configuration:</strong> Each suite gets its own dedicated incubators
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">CO2 Incubators per Suite</label>
                  <input
                    type="number"
                    min="1"
                    value={incubatorConfig.co2CountPerSuite}
                    onChange={(e) => setIncubatorConfig({ ...incubatorConfig, co2CountPerSuite: parseInt(e.target.value) || 1 })}
                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">Total: {incubatorConfig.co2CountPerSuite * suites.length} across all suites</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Low O2 Incubators per Suite</label>
                  <input
                    type="number"
                    min="1"
                    value={incubatorConfig.lowOxygenCountPerSuite}
                    onChange={(e) => setIncubatorConfig({ ...incubatorConfig, lowOxygenCountPerSuite: parseInt(e.target.value) || 1 })}
                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">Total: {incubatorConfig.lowOxygenCountPerSuite * suites.length} across all suites</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Patients per Incubator</label>
                  <input
                    type="number"
                    min="1"
                    value={incubatorConfig.patientsPerIncubator}
                    onChange={(e) => setIncubatorConfig({ ...incubatorConfig, patientsPerIncubator: parseInt(e.target.value) || 1 })}
                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div className="pt-2 border-t border-gray-200">
                  <p className="text-xs font-medium text-gray-700 mb-2">CO2 Capacity per Vessel:</p>
                  {Object.entries(incubatorConfig.co2Capacity).map(([vessel, capacity]) => (
                    <div key={vessel} className="flex items-center justify-between mb-1.5">
                      <span className="text-xs text-gray-600">{vessel}:</span>
                      <input
                        type="number"
                        min="1"
                        value={capacity}
                        onChange={(e) => setIncubatorConfig({
                          ...incubatorConfig,
                          co2Capacity: { ...incubatorConfig.co2Capacity, [vessel]: parseInt(e.target.value) }
                        })}
                        className="w-16 px-2 py-0.5 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-gray-200">
                  <p className="text-xs font-medium text-gray-700 mb-2">Low O2 Capacity per Vessel:</p>
                  {Object.entries(incubatorConfig.lowOxygenCapacity).map(([vessel, capacity]) => (
                    <div key={vessel} className="flex items-center justify-between mb-1.5">
                      <span className="text-xs text-gray-600">{vessel}:</span>
                      <input
                        type="number"
                        min="1"
                        value={capacity}
                        onChange={(e) => setIncubatorConfig({
                          ...incubatorConfig,
                          lowOxygenCapacity: { ...incubatorConfig.lowOxygenCapacity, [vessel]: parseInt(e.target.value) }
                        })}
                        className="w-16 px-2 py-0.5 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Workforce Configuration (Constrained only) */}
            {activeTab === 'constrained' && (
              <div className="bg-white rounded shadow border border-gray-200">
                <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
                  <h3 className="text-sm font-semibold text-gray-900">Workforce Setup</h3>
                </div>
                <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">MFG Operators</label>
                    <input
                      type="number"
                      min="1"
                      value={workforceConfig.mfgOperators}
                      onChange={(e) => setWorkforceConfig({ ...workforceConfig, mfgOperators: parseInt(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">QA Operators</label>
                    <input
                      type="number"
                      min="1"
                      value={workforceConfig.qaOperators}
                      onChange={(e) => setWorkforceConfig({ ...workforceConfig, qaOperators: parseInt(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">QC Operators</label>
                    <input
                      type="number"
                      min="1"
                      value={workforceConfig.qcOperators}
                      onChange={(e) => setWorkforceConfig({ ...workforceConfig, qcOperators: parseInt(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">MFG Shifts/Day</label>
                    <input
                      type="number"
                      min="1"
                      max="3"
                      value={workforceConfig.mfgShifts}
                      onChange={(e) => setWorkforceConfig({ ...workforceConfig, mfgShifts: parseInt(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Hours per Shift</label>
                    <input
                      type="number"
                      min="1"
                      value={workforceConfig.mfgHoursPerShift}
                      onChange={(e) => setWorkforceConfig({ ...workforceConfig, mfgHoursPerShift: parseInt(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Working Days/Week</label>
                    <input
                      type="number"
                      min="1"
                      max="7"
                      value={workforceConfig.workingDaysPerWeek}
                      onChange={(e) => setWorkforceConfig({ ...workforceConfig, workingDaysPerWeek: parseInt(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Simulation Parameters */}
            {activeTab !== 'cogs' && (
              <div className="bg-white rounded shadow border border-gray-200">
                <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
                  <h3 className="text-sm font-semibold text-gray-900">Simulation Parameters</h3>
                </div>
                <div className="p-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Duration (months)</label>
                    <input
                      type="number"
                      min="1"
                      max="24"
                      value={simParams.durationMonths}
                      onChange={(e) => setSimParams({ ...simParams, durationMonths: parseInt(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  
                  {activeTab === 'constrained' && (
                    <div className="bg-amber-50 border border-amber-200 rounded p-2">
                      <p className="text-xs text-amber-900">
                        <strong>Note:</strong> Constrained mode finds the maximum achievable capacity given workforce and facility constraints.
                      </p>
                    </div>
                  )}
                  
                  {activeTab === 'unconstrained' && (
                    <div className="bg-blue-50 border border-blue-200 rounded p-2">
                      <p className="text-xs text-blue-900">
                        <strong>Note:</strong> Unconstrained mode calculates maximum possible capacity with unlimited workforce.
                      </p>
                    </div>
                  )}
                  
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Kitting Hours/Batch</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={workforceConfig.kittingHoursPerBatch}
                      onChange={(e) => setWorkforceConfig({ ...workforceConfig, kittingHoursPerBatch: parseFloat(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Record Review Hours/Batch</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={workforceConfig.recordReviewHoursPerBatch}
                      onChange={(e) => setWorkforceConfig({ ...workforceConfig, recordReviewHoursPerBatch: parseFloat(e.target.value) })}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <button
                    onClick={runCalculation}
                    disabled={isCalculating}
                    className="w-full mt-3 bg-blue-600 text-white px-4 py-2 rounded font-medium hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center text-sm shadow"
                  >
                    {isCalculating ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        Calculating...
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 mr-2" />
                        Run Calculation
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Main Content Area */}
          <div className="flex-1 space-y-6">
            {/* Process Table Editor */}
            <div className="bg-white rounded shadow border border-gray-200">
              <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
                <h3 className="text-sm font-semibold text-gray-900">Process Configuration</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Process</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Day</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Hours</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">MFG</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">QA</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Vessel</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Vessel Qty</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Incubator</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Incubation (hrs)</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {processTable.map((process, idx) => (
                      <tr key={idx} className="hover:bg-gray-50 transition-colors">
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={process.name}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].name = e.target.value;
                              setProcessTable(newTable);
                            }}
                            className="w-28 px-2 py-0.5 border border-gray-300 rounded text-xs font-medium focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            value={process.dayOffset}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].dayOffset = parseInt(e.target.value) || 0;
                              setProcessTable(newTable);
                            }}
                            className="w-14 px-2 py-0.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            value={process.hours}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].hours = parseInt(e.target.value) || 0;
                              setProcessTable(newTable);
                            }}
                            className="w-14 px-2 py-0.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            value={process.mfgPeople}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].mfgPeople = parseInt(e.target.value) || 0;
                              setProcessTable(newTable);
                            }}
                            className="w-14 px-2 py-0.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            value={process.qaStaff}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].qaStaff = parseInt(e.target.value) || 0;
                              setProcessTable(newTable);
                            }}
                            className="w-14 px-2 py-0.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="string"
                            value={process.vesselSize}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].vesselSize= parseInt(e.target.value) || 0;
                              setProcessTable(newTable);
                            }}
                            className="w-14 px-2 py-0.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="string"
                            value={process.vesselQty}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].vesselQty= parseInt(e.target.value) || 0;
                              setProcessTable(newTable);
                            }}
                            className="w-14 px-2 py-0.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="string"
                            value={process.incubatorType}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].incubatorType= parseInt(e.target.value) || 0;
                              setProcessTable(newTable);
                            }}
                            className="w-14 px-2 py-0.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </td>    
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            value={process.incubationDuration}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].incubationDuration = parseInt(e.target.value) || 0;
                              setProcessTable(newTable);
                            }}
                            className="w-16 px-2 py-0.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={process.stage}
                            onChange={(e) => {
                              const newTable = [...processTable];
                              newTable[idx].stage = parseInt(e.target.value);
                              setProcessTable(newTable);
                            }}
                            className={`px-2 py-0.5 rounded text-xs font-medium border focus:ring-1 focus:ring-blue-500 focus:border-blue-500 ${
                              process.stage === 1 ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-green-100 text-green-700 border-green-200'
                            }`}
                          >
                            <option value={1}>Stage 1</option>
                            <option value={2}>Stage 2</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

        {/* Results Display */}
        {calculationResults && activeTab !== 'cogs' && (
          <>
            {/* KPI Cards - Tableau Style */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white rounded shadow border border-gray-200 p-4">
                <div className="text-xs font-medium text-gray-500 mb-1">Total Unconstrained Capacity 24/7</div>
                <div className="text-3xl font-bold text-blue-600">{calculationResults.totalCapacity}</div>
                <div className="text-xs text-gray-500 mt-1">batches over {simParams.durationMonths} months</div>
              </div>
              
              <div className="bg-white rounded shadow border border-gray-200 p-4">
                <div className="text-xs font-medium text-gray-500 mb-1">Monthly Average</div>
                <div className="text-3xl font-bold text-green-600">
                  {(calculationResults.totalCapacity / simParams.durationMonths).toFixed(0)}
                </div>
                <div className="text-xs text-gray-500 mt-1">batches per month</div>
              </div>
              
              <div className="bg-white rounded shadow border border-gray-200 p-4">
                <div className="text-xs font-medium text-gray-500 mb-1">Batches Scheduled</div>
                <div className="text-3xl font-bold text-purple-600">{calculationResults.batchesScheduled}</div>
                <div className="text-xs text-gray-500 mt-1">successfully placed</div>
              </div>
              {calculationResults.utilizationMetrics && (
                <div className="bg-white rounded shadow border border-gray-200 p-4">
                  <div className="text-xs font-medium text-gray-500 mb-1">Current Bottleneck</div>
                  <div className="text-2xl font-bold text-red-600">
                    {calculationResults.utilizationMetrics.bottleneck}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">Most constrained resource</div>
                </div>
              )}
              {calculationResults.utilizationMetrics && (
                <div className="bg-white rounded shadow border border-gray-200 p-4">
                  <div className="text-xs font-medium text-gray-500 mb-1">BSC Utilization</div>
                  <div className="text-3xl font-bold text-blue-600">
                    {Math.round(calculationResults.utilizationMetrics.bscUtilization)}%
                  </div>
                  <div className="text-xs text-gray-500 mt-1">of total cabinet hours</div>
                </div>
              )}
              {calculationResults.utilizationMetrics && (
                <div className="bg-white rounded shadow border border-gray-200 p-4">
                  <div className="text-xs font-medium text-gray-500 mb-1">CO₂ Incubator Utilization</div>
                  <div className="text-3xl font-bold text-green-600">
                    {Math.round(calculationResults.utilizationMetrics.co2Utilization)}%
                  </div>
                  <div className="text-xs text-gray-500 mt-1">of total CO₂ incubator hours</div>
                </div>
              )}

              {calculationResults.utilizationMetrics && (
                <div className="bg-white rounded shadow border border-gray-200 p-4">
                  <div className="text-xs font-medium text-gray-500 mb-1">Low-O₂ Incubator Utilization</div>
                  <div className="text-3xl font-bold text-teal-600">
                    {Math.round(calculationResults.utilizationMetrics.lowO2Utilization)}%
                  </div>
                  <div className="text-xs text-gray-500 mt-1">of total Low-O₂ incubator hours</div>
                </div>
              )}
      
            </div>
            
            {/* Staff Requirements for Unconstrained Mode */}
            {calculationResults.staffRequirements && (
              <div className="bg-white rounded shadow border border-gray-200">
                <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
                  <h3 className="text-sm font-semibold text-gray-900">Required Staffing Levels</h3>
                </div>
                <div className="p-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <div className="text-xs font-medium text-gray-500 mb-1">Peak Concurrent MFG Hourly Staff</div>
                      <div className="text-2xl font-bold text-orange-600">{Math.round(calculationResults.staffRequirements.peakMfgStaff)}</div>
                      <div className="text-xs text-gray-500">operators</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-gray-500 mb-1">Average Concurrent MFG Hourly Staff</div>
                      <div className="text-2xl font-bold text-orange-500">{Math.round(calculationResults.staffRequirements.avgMfgStaff)}</div>
                      <div className="text-xs text-gray-500">operators</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-gray-500 mb-1">Peak Concurrent Hourly QA Staff</div>
                      <div className="text-2xl font-bold text-teal-600">{calculationResults.staffRequirements.peakQaStaff}</div>
                      <div className="text-xs text-gray-500">operators</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-gray-500 mb-1">Average Concurrent Hourly QA Staff</div>
                      <div className="text-2xl font-bold text-teal-500">{Math.round(calculationResults.staffRequirements.avgQaStaff)}</div>
                      <div className="text-xs text-gray-500">operators</div>
                    </div>

                    {/* Hiring Requirements (FTEs) */}
                    {calculationResults.hiringRequirements && (
                      <>
                        <div>
                          <div className="text-xs font-medium text-gray-500 mb-1">MFG FTE Required - 8 hrs Shifts / 85% Availability</div>
                          <div className="text-2xl font-bold text-indigo-600">
                            {calculationResults.hiringRequirements.mfgFTE}
                          </div>
                          <div className="text-xs text-gray-500">Minimum Full-Time Equivalents</div>
                        </div>
                        <div>
                          <div className="text-xs font-medium text-gray-500 mb-1">QA FTE Required - 8 hrs Shifts / 85% Availability</div>
                          <div className="text-2xl font-bold text-indigo-500">
                            {calculationResults.hiringRequirements.qaFTE}
                          </div>
                          <div className="text-xs text-gray-500">Minimum Full-Time Equivalents</div>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="mt-3 p-3 bg-blue-50 rounded border border-blue-200">
                    <p className="text-xs text-blue-900">
                      <strong>Recommendation:</strong> Staff at peak hourly levels ({calculationResults.staffRequirements.peakMfgStaff} MFG, {calculationResults.staffRequirements.peakQaStaff} QA) to achieve {calculationResults.totalCapacity} batches over {simParams.durationMonths} months.
                    </p>
                  </div>
                  
                </div>
              </div>
            )}

            {/* Monthly Capacity Chart */}
            <div className="bg-white rounded shadow border border-gray-200">
              <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900">Monthly Capacity</h3>
                <div className="flex gap-2">
                  <button
                    onClick={exportSummaryCSV}
                    className="flex items-center px-3 py-1.5 bg-blue-600 text-white rounded text-xs hover:bg-blue-700 transition-colors shadow-sm"
                  >
                    <Download className="w-3 h-3 mr-1.5" />
                    Summary
                  </button>
                  <button
                    onClick={exportToCSV}
                    className="flex items-center px-3 py-1.5 bg-green-600 text-white rounded text-xs hover:bg-green-700 transition-colors shadow-sm"
                  >
                    <Download className="w-3 h-3 mr-1.5" />
                    Schedule
                  </button>
                </div>
              </div>
              
              <div className="p-6">
                <div className="flex items-end justify-between h-64 border-b border-l border-gray-300">
                  {calculationResults.monthlyCapacity.map((capacity, idx) => {
                    const maxCapacity = Math.max(...calculationResults.monthlyCapacity);
                    const heightPercent = maxCapacity > 0 ? (capacity / maxCapacity) * 100 : 0;
                    return (
                      <div key={idx} className="flex flex-col items-center flex-1 px-1">
                        <div
                          className="w-full bg-blue-500 rounded-t hover:bg-blue-600 transition-colors cursor-pointer relative group"
                          style={{ height: `${heightPercent}%`, minHeight: capacity > 0 ? '8px' : '0' }}
                          title={`Month ${idx + 1}: ${capacity} batches`}
                        >
                          <div className="absolute -top-6 left-1/2 transform -translate-x-1/2 bg-gray-900 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                            {capacity} batches
                          </div>
                        </div>
                        <span className="text-xs text-gray-500 mt-2 font-medium">M{idx + 1}</span>
                        <span className="text-xs font-semibold text-blue-600">{capacity}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Schedule Preview */}
            <div className="bg-white rounded shadow border border-gray-200">
              <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
                <h3 className="text-sm font-semibold text-gray-900">Schedule Preview (First 10 Processes)</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Batch</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Process</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Stage</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Start (hr)</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">End (hr)</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">BSC</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Suite</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Incubator</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Staff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {calculationResults.schedule.slice(0, 10).map((proc, idx) => (
                      <tr key={idx} className="hover:bg-gray-50 transition-colors">
                        <td className="px-3 py-2 font-semibold text-gray-900">{proc.batchId}</td>
                        <td className="px-3 py-2 text-gray-700">{proc.processName}</td>
                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            proc.stage === 1 ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
                          }`}>
                            {proc.stage}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-gray-600">{proc.startHour}</td>
                        <td className="px-3 py-2 text-gray-600">{proc.endHour}</td>
                        <td className="px-3 py-2 text-gray-600">BSC-{proc.bscIndex + 1}</td>
                        <td className="px-3 py-2 text-gray-600">{proc.suiteName}</td>
                        <td className="px-3 py-2 text-gray-600">
                          {proc.incubatorIndex !== -1 ? `${proc.incubatorType}-${proc.incubatorIndex + 1}` : 'N/A'}
                        </td>
                        <td className="px-3 py-2 text-gray-600">
                          MFG: {proc.mfgPeople} | QA: {proc.qaStaff}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* COGS Tab */}
        {activeTab === 'cogs' && (
          <>
            <div className="bg-white rounded shadow border border-gray-200 p-8">
              <div className="text-center py-12">
                <Settings className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h2 className="text-2xl font-bold text-gray-900 mb-2">COGS Analysis</h2>
                <p className="text-gray-600 mb-6">
                  Cost of Goods Sold analysis will be implemented based on your specific cost structure.
                </p>
                <div className="max-w-2xl mx-auto text-left bg-blue-50 rounded border border-blue-200 p-6">
                  <h3 className="font-bold text-gray-900 mb-3">Suggested COGS Components:</h3>
                  <ul className="space-y-2 text-sm text-gray-700">
                    <li className="flex items-start">
                      <span className="text-blue-600 mr-2">•</span>
                      <span>Labor costs (MFG, QA, QC) based on hourly rates and utilization</span>
                    </li>
                    <li className="flex items-start">
                      <span className="text-blue-600 mr-2">•</span>
                      <span>Equipment depreciation and maintenance costs</span>
                    </li>
                    <li className="flex items-start">
                      <span className="text-blue-600 mr-2">•</span>
                      <span>Consumables and materials per batch</span>
                    </li>
                    <li className="flex items-start">
                      <span className="text-blue-600 mr-2">•</span>
                      <span>Facility overhead allocation</span>
                    </li>
                    <li className="flex items-start">
                      <span className="text-blue-600 mr-2">•</span>
                      <span>Quality control testing costs</span>
                    </li>
                    <li className="flex items-start">
                      <span className="text-blue-600 mr-2">•</span>
                      <span>Batch record review and documentation</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      </div>
    </div>
  </div>
  );
};

export default CapacityPlanner;
