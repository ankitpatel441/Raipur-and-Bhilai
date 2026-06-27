// DDOS - Raipur-Bhilai Heavy Vehicle Dust Mitigation Dashboard Logic

// Global state tracking
const state = {
  // Retrofits active on the mock truck
  retrofits: {
    tarpaulin: false,
    seals: false,
    misting: false,
    aerodynamics: false
  },
  // Simulation sliders
  fleetCoverage: 0, // % of fleet retrofitted
  preTransitMoisture: 0, // % loading-yard moisture
  selectedNode: "tatibandh", // current map node
  
  // Charts
  charts: {
    apportionment: null,
    recovery: null
  }
};

// Canvas Particle Engine Variables
let canvas, ctx;
let particles = [];
let animationId;

// Initialize Dashboard
window.addEventListener("DOMContentLoaded", () => {
  initCanvas();
  initCharts();
  initMapEvents();
  initHotspots();
  
  // Trigger initial math update
  updateFleetSim();
  
  // Start IoT Live Log
  startIoTStream();

  // Tab switcher binding
  window.switchTab = (tabId) => {
    // Hide all tab contents
    document.querySelectorAll(".tab-content").forEach(el => el.classList.remove("active"));
    document.querySelectorAll(".tab-btn").forEach(el => {
      el.classList.remove("active");
      el.setAttribute("aria-selected", "false");
    });
    
    // Show active tab
    document.getElementById(tabId).classList.add("active");
    const activeBtn = document.getElementById(`btn-${tabId}`);
    activeBtn.classList.add("active");
    activeBtn.setAttribute("aria-selected", "true");
  };

  // Add keyboard listeners for accessibility
  document.querySelectorAll(".control-item").forEach(item => {
    item.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        item.click();
      }
    });
  });
});

// Window resize handler
window.addEventListener("resize", () => {
  if (state.charts.apportionment) state.charts.apportionment.resize();
  if (state.charts.recovery) state.charts.recovery.resize();
  resizeCanvas();
});

// -------------------------------------------------------------
// 1. Interactive Truck Hotspots & Controls
// -------------------------------------------------------------

function initHotspots() {
  // Bind SVG elements clicking to control toggling
  const hotMap = {
    "hotspot_tarpaulin": "tarpaulin",
    "hotspot_seals": "seals",
    "hotspot_misting": "misting",
    "hotspot_aerodynamics": "aerodynamics"
  };

  Object.entries(hotMap).forEach(([svgId, componentId]) => {
    const el = document.getElementById(svgId);
    if (el) {
      el.addEventListener("click", () => toggleComponent(componentId));
      
      // Hover effects to display text labels on SVG
      el.addEventListener("mouseenter", () => {
        document.getElementById(`lbl-${componentId}`).setAttribute("opacity", "1");
        const line = document.getElementById(`line-${componentId}`);
        if (line) line.setAttribute("opacity", "0.6");
      });
      el.addEventListener("mouseleave", () => {
        document.getElementById(`lbl-${componentId}`).setAttribute("opacity", "0");
        const line = document.getElementById(`line-${componentId}`);
        if (line) line.setAttribute("opacity", "0");
      });
    }
  });
}

function toggleComponent(id) {
  state.retrofits[id] = !state.retrofits[id];
  
  // Update control card state
  const ctrlCard = document.getElementById(`ctrl-${id}`);
  if (state.retrofits[id]) {
    ctrlCard.classList.add("active");
    ctrlCard.setAttribute("aria-pressed", "true");
  } else {
    ctrlCard.classList.remove("active");
    ctrlCard.setAttribute("aria-pressed", "false");
  }

  // Update SVG elements
  updateSVGRepresentation();

  // Update Detail Specs box
  updateSpecBoard(id);

  // Recalculate and update charts/KPIs
  calculateMitigationMetrics();
}

function updateSVGRepresentation() {
  // Tarp Cover Cover element opacity
  const tarp = document.getElementById("tarpCover");
  if (state.retrofits.tarpaulin) {
    tarp.setAttribute("opacity", "0.95");
    tarp.setAttribute("stroke", "var(--accent-cyan)");
    tarp.setAttribute("fill", "#27272a");
  } else {
    tarp.setAttribute("opacity", "0.1");
    tarp.setAttribute("stroke", "#3f3f46");
    tarp.setAttribute("fill", "#18181b");
  }

  // Tailgate Seal glow
  const gateSeal = document.getElementById("gateSeal");
  if (state.retrofits.seals) {
    gateSeal.setAttribute("stroke", "var(--accent-cyan)");
    gateSeal.classList.remove("hotspot-glow");
  } else {
    gateSeal.setAttribute("stroke", "var(--accent-amber)");
    gateSeal.classList.add("hotspot-glow");
  }

  // Misting Nozzle Spray clouds
  const svgMist = document.getElementById("svgMisting");
  svgMist.setAttribute("opacity", state.retrofits.misting ? "1" : "0");

  // Aerodynamic Diffusers opacity
  const aero = document.getElementById("aeroDiffuser");
  aero.setAttribute("opacity", state.retrofits.aerodynamics ? "1" : "0.2");
}

function updateSpecBoard(id) {
  const spec = DUST_MITIGATION_DATA.components[id];
  const titleEl = document.getElementById("tech-title");
  const descEl = document.getElementById("tech-desc");
  
  if (state.retrofits[id]) {
    titleEl.innerHTML = `<span class="text-cyan">✓ INSTALLED:</span> ${spec.name}`;
    descEl.innerHTML = `
      <strong>Material:</strong> ${spec.material}<br><br>
      <strong>Mechanism:</strong> ${spec.mechanism}<br><br>
      <strong>Retrofitted Cost:</strong> ₹${spec.costINR.toLocaleString('en-IN')} per dumper cargo box.
    `;
  } else {
    titleEl.innerHTML = `<span class="text-amber">⚠️ NOT INSTALLED:</span> ${spec.name}`;
    descEl.innerHTML = `
      This component is currently disabled. Toggle to review specifications. 
      Active parameters: <em>${spec.description}</em>
    `;
  }
}

// -------------------------------------------------------------
// 2. Calculations & Core Simulation Engine
// -------------------------------------------------------------

function updateFleetSim() {
  // Sync slider inputs to state
  state.fleetCoverage = parseInt(document.getElementById("fleetSlider").value);
  document.getElementById("fleet-val").innerText = `${state.fleetCoverage}%`;

  state.preTransitMoisture = parseInt(document.getElementById("moistureSlider").value);
  
  let dampLabel = "Dry Ore/Coal";
  if (state.preTransitMoisture > 25) dampLabel = "Slightly Damped";
  if (state.preTransitMoisture > 55) dampLabel = "Optimal Moisture (2%)";
  if (state.preTransitMoisture > 85) dampLabel = "Heavy Wet Slurry (Risk of runoff)";
  document.getElementById("moisture-val").innerText = `${state.preTransitMoisture}% (${dampLabel})`;

  // Recalculate metrics based on new slider figures
  calculateMitigationMetrics();
}

function calculateMitigationMetrics() {
  const data = DUST_MITIGATION_DATA;
  
  // Calculate mitigation rate of a single truck:
  // tarp = 45%, seals = 20%, misting = 25%, aero = 10%
  const singleTruckMit = 
    (state.retrofits.tarpaulin ? data.components.tarpaulin.mitigationRate : 0) +
    (state.retrofits.seals ? data.components.seals.mitigationRate : 0) +
    (state.retrofits.misting ? data.components.misting.mitigationRate : 0) +
    (state.retrofits.aerodynamics ? data.components.aerodynamics.mitigationRate : 0);
  
  document.getElementById("mitigation-efficiency").innerText = `MITIGATION: ${Math.round(singleTruckMit * 100)}%`;

  // Calculate fleet-wide dust reduction
  const coverageFrac = state.fleetCoverage / 100;
  const moistureFrac = state.preTransitMoisture / 100;

  // Moisture reduces baseline emissions by up to 35% on unoptimized components, but has diminishing returns if optimized.
  const moistureEffect = moistureFrac * 0.35;
  
  // Total reduction formula (Fugitive Dust)
  // Combine fleet optimization and moisture controls
  let dustMitigationPercent = (coverageFrac * singleTruckMit) + (moistureEffect * (1 - (coverageFrac * singleTruckMit)));
  dustMitigationPercent = Math.min(0.95, dustMitigationPercent); // Cap at 95% maximum efficiency

  // 1. KPI Dust prevented
  const baselineDust = data.metrics.baselineFugitiveDustTonsPerDay;
  const currentDustOutflow = baselineDust * (1 - dustMitigationPercent);
  const tonsPrevented = baselineDust * dustMitigationPercent;

  document.getElementById("kpi-pm-val").innerText = `${currentDustOutflow.toFixed(1)} T/Day`;
  document.getElementById("kpi-pm-diff").innerText = `-${tonsPrevented.toFixed(1)} T/Day`;
  document.getElementById("kpi-pm-diff").className = tonsPrevented > 0 ? "text-green" : "text-amber";

  // 2. Map Station AQI updates & Corridor Avg AQI
  let sumStationPM = 0;
  
  data.stations.forEach(st => {
    // Baseline station PM10 contains:
    // 21% direct truck cargo dust (affected by overall mitigation)
    // 29% road dust resuspension.
    // If seals and covers are deployed fleet-wide, cargo spillage decreases, which reduces resuspended road dust.
    // We assume EPDM seals reduce road dust source by 40% when fleet coverage is 100%.
    const directTruckContribution = st.baselinePM10 * 0.21 * dustMitigationPercent;
    
    const sealsCoverage = state.retrofits.seals ? coverageFrac : 0;
    const roadDustContribution = st.baselinePM10 * 0.29 * (sealsCoverage * 0.40);
    
    const currentPM10 = Math.max(25, st.baselinePM10 - directTruckContribution - roadDustContribution);
    sumStationPM += currentPM10;

    // Calculate station AQI from PM10
    const currentAQI = pm10ToAQI(currentPM10);
    
    // Update map circle indicator colors based on new AQI
    const circle = document.getElementById(`node-${st.id}-circle`);
    if (circle) {
      if (currentAQI <= 100) {
        circle.setAttribute("fill", "var(--accent-cyan)");
      } else if (currentAQI <= 200) {
        circle.setAttribute("fill", "var(--accent-green)");
      } else if (currentAQI <= 300) {
        circle.setAttribute("fill", "var(--accent-amber)");
      } else {
        circle.setAttribute("fill", "var(--accent-red)");
      }
    }
  });

  const avgCorridorPM = sumStationPM / data.stations.length;
  const avgCorridorAQI = Math.round(pm10ToAQI(avgCorridorPM));

  // Update AQI KPI card
  const aqiValEl = document.getElementById("kpi-aqi-val");
  const aqiDiffEl = document.getElementById("kpi-aqi-diff");
  const headerBadge = document.getElementById("statusIndicator");
  const headerLabel = document.getElementById("statusLabel");

  aqiValEl.innerText = avgCorridorAQI;
  
  // Safe WHO annual PM10 limit is 15 µg/m³ (WHO 24h standard is 45 µg/m³). Let's compare to 60 µg/m³ standard.
  const percentAboveWHO = Math.round((avgCorridorPM / 15) * 100);
  aqiDiffEl.innerText = `${percentAboveWHO}%`;

  if (avgCorridorAQI <= 100) {
    aqiValEl.className = "kpi-value text-cyan";
    aqiDiffEl.className = "text-green";
    headerBadge.className = "status-indicator optimized";
    headerLabel.innerText = "CORRIDOR OPTIMIZED (CLEAN AIR)";
    document.getElementById("routeLineOpt").style.opacity = "1";
  } else if (avgCorridorAQI <= 200) {
    aqiValEl.className = "kpi-value text-green";
    aqiDiffEl.className = "text-green";
    headerBadge.className = "status-indicator optimized";
    headerLabel.innerText = "MODERATE DUST EXPOSURE";
    document.getElementById("routeLineOpt").style.opacity = "0.6";
  } else {
    aqiValEl.className = "kpi-value text-amber";
    aqiDiffEl.className = "text-red";
    headerBadge.className = "status-indicator";
    headerLabel.innerText = "CORRIDOR UNOPTIMIZED (HEAVY DUST)";
    document.getElementById("routeLineOpt").style.opacity = "0";
  }

  // 3. Safety KPI (Visibility)
  // PM10 affects visual attenuation
  const visibilityMeters = Math.min(350, Math.max(35, Math.round(45 + (1 - (avgCorridorPM / 300)) * 255)));
  const safetyValEl = document.getElementById("kpi-safety-val");
  const safetyDiffEl = document.getElementById("kpi-safety-diff");
  
  safetyValEl.innerText = `${visibilityMeters} meters`;
  if (visibilityMeters < 80) {
    safetyValEl.style.color = "var(--accent-red)";
    safetyDiffEl.innerText = "CRITICAL RISK";
    safetyDiffEl.className = "text-red";
  } else if (visibilityMeters < 180) {
    safetyValEl.style.color = "var(--accent-amber)";
    safetyDiffEl.innerText = "MODERATE RISK";
    safetyDiffEl.className = "text-amber";
  } else {
    safetyValEl.style.color = "var(--accent-cyan)";
    safetyDiffEl.innerText = "SAFE TRANSIT";
    safetyDiffEl.className = "text-green";
  }

  // 4. ROI Economics (Savings)
  // Payloads lost per trip = 25 tons * spillage (0.15%).
  // Cover saves 50%, seals save 40%, mist saves 10%.
  const singleCargoSavingRate = 
    (state.retrofits.tarpaulin ? 0.50 : 0) +
    (state.retrofits.seals ? 0.40 : 0) +
    (state.retrofits.misting ? 0.10 : 0);
  
  const dailyCargoLossBase = data.metrics.averagePayloadTons * data.metrics.averageSpillageRate * data.metrics.averageTripsPerDay * 1000; // in kg
  const dailyCargoSavedKg = dailyCargoLossBase * singleCargoSavingRate;
  const cargoSavedINR = (dailyCargoSavedKg / 1000) * data.metrics.cargoCostPerTon;

  // Aerodynamic fuel savings
  let fuelSavedINR = 0;
  if (state.retrofits.aerodynamics) {
    const fuelSavedLiters = data.metrics.averageFuelLitersPerDay * data.metrics.aerodynamicFuelSavingPercent;
    fuelSavedINR = fuelSavedLiters * data.metrics.fuelCostPerLiter;
  }

  const dailySavingsPerTruck = cargoSavedINR + fuelSavedINR;
  const monthlySavingsPerTruck = dailySavingsPerTruck * 26; // 26 working days

  document.getElementById("kpi-econ-val").innerText = `₹${Math.round(monthlySavingsPerTruck).toLocaleString('en-IN')}/Mo`;
  
  // Calculate payback period for setup
  const totalRetrofitCost = 
    (state.retrofits.tarpaulin ? data.components.tarpaulin.costINR : 0) +
    (state.retrofits.seals ? data.components.seals.costINR : 0) +
    (state.retrofits.misting ? data.components.misting.costINR : 0) +
    (state.retrofits.aerodynamics ? data.components.aerodynamics.costINR : 0);

  const paybackEl = document.getElementById("kpi-econ-diff");
  if (dailySavingsPerTruck > 0 && totalRetrofitCost > 0) {
    const paybackDays = Math.ceil(totalRetrofitCost / dailySavingsPerTruck);
    paybackEl.innerText = `Payback: ~${paybackDays} Days`;
    paybackEl.className = "text-green text-mono";
  } else {
    paybackEl.innerText = "Payback: N/A";
    paybackEl.className = "text-muted text-mono";
  }

  // Update floating popover text if visible
  if (document.getElementById("mapPopover").classList.contains("visible")) {
    showNodeDetails(state.selectedNode);
  }

  // Refresh Charts
  updateChartsData(dustMitigationPercent);
}

// Convert PM10 concentration (µg/m³) to CPCB Indian AQI
function pm10ToAQI(pm10) {
  if (pm10 <= 50) {
    return pm10;
  } else if (pm10 <= 100) {
    return 50 + (pm10 - 50) * (100 - 50) / (100 - 50);
  } else if (pm10 <= 250) {
    return 100 + (pm10 - 100) * (200 - 100) / (250 - 100);
  } else if (pm10 <= 350) {
    return 200 + (pm10 - 250) * (300 - 200) / (350 - 250);
  } else if (pm10 <= 430) {
    return 300 + (pm10 - 350) * (400 - 300) / (430 - 350);
  } else {
    return 400 + (pm10 - 430) * (500 - 400) / (500 - 430);
  }
}

// -------------------------------------------------------------
// 3. ECharts Realization
// -------------------------------------------------------------

function initCharts() {
  // Chart 1: PM10 Source Apportionment Pie Chart
  const apportionmentDom = document.getElementById("aqiChart");
  state.charts.apportionment = echarts.init(apportionmentDom);
  
  const pieOption = {
    title: {
      text: 'Raipur-Bhilai Ambient PM10 Source Apportionment',
      left: 'center',
      textStyle: { color: '#f4f4f5', fontSize: 11, fontFamily: 'DM Sans' }
    },
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c}% ({d}%)'
    },
    legend: {
      orient: 'horizontal',
      bottom: '0',
      textStyle: { color: '#a1a1aa', fontSize: 8 },
      itemWidth: 10,
      itemHeight: 10
    },
    series: [
      {
        name: 'Sources',
        type: 'pie',
        radius: ['35%', '60%'],
        center: ['50%', '45%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 6,
          borderColor: '#09090b',
          borderWidth: 2
        },
        label: { show: false },
        emphasis: {
          label: {
            show: true,
            fontSize: 10,
            fontWeight: 'bold',
            color: '#f4f4f5'
          }
        },
        data: DUST_MITIGATION_DATA.sourceApportionment.map((item, idx) => {
          // Color coding slices
          let color = '#52525b';
          if (idx === 0) color = '#f59e0b'; // Road dust
          if (idx === 1) color = '#06b6d4'; // Heavy vehicle cargo dust
          if (idx === 4) color = '#3b82f6'; // Diesel exhaust
          
          return {
            ...item,
            itemStyle: { color: color }
          };
        })
      }
    ]
  };

  state.charts.apportionment.setOption(pieOption);
}

function updateChartsData(dustMitigationPercent) {
  if (!state.charts.apportionment) return;

  // Highlighting or adjusting the pie chart slice dynamically to show reduction
  const cargoDustBasePercent = 21;
  const currentCargoContribution = cargoDustBasePercent * (1 - dustMitigationPercent);
  
  const roadDustBasePercent = 29;
  const sealsCoverage = state.retrofits.seals ? (state.fleetCoverage / 100) : 0;
  const currentRoadContribution = roadDustBasePercent - (roadDustBasePercent * sealsCoverage * 0.40 * 0.3); // 30% reduction max

  const updatedSourceData = DUST_MITIGATION_DATA.sourceApportionment.map((item, idx) => {
    let value = item.value;
    if (idx === 0) value = parseFloat(currentRoadContribution.toFixed(1));
    if (idx === 1) value = parseFloat(currentCargoContribution.toFixed(1));
    return {
      value: value,
      name: item.name
    };
  });

  state.charts.apportionment.setOption({
    series: [
      {
        data: updatedSourceData.map((item, idx) => {
          let color = '#52525b';
          if (idx === 0) color = '#f59e0b'; // Road dust
          if (idx === 1) color = '#06b6d4'; // Cargo dust
          if (idx === 4) color = '#3b82f6'; // Exhaust
          return {
            ...item,
            itemStyle: { color: color }
          };
        })
      }
    ]
  });
}

// -------------------------------------------------------------
// 4. Map Event Controls
// -------------------------------------------------------------

function initMapEvents() {
  // Render default node details
  showNodeDetails("tatibandh");
}

function showNodeDetails(nodeId) {
  state.selectedNode = nodeId;
  const st = DUST_MITIGATION_DATA.stations.find(s => s.id === nodeId);
  if (!st) return;

  // Calculate customized metrics for this node under current simulation variables
  const singleTruckMit = 
    (state.retrofits.tarpaulin ? DUST_MITIGATION_DATA.components.tarpaulin.mitigationRate : 0) +
    (state.retrofits.seals ? DUST_MITIGATION_DATA.components.seals.mitigationRate : 0) +
    (state.retrofits.misting ? DUST_MITIGATION_DATA.components.misting.mitigationRate : 0) +
    (state.retrofits.aerodynamics ? DUST_MITIGATION_DATA.components.aerodynamics.mitigationRate : 0);

  const coverageFrac = state.fleetCoverage / 100;
  const moistureFrac = state.preTransitMoisture / 100;
  const moistureEffect = moistureFrac * 0.35;
  
  let dustMitigationPercent = (coverageFrac * singleTruckMit) + (moistureEffect * (1 - (coverageFrac * singleTruckMit)));
  dustMitigationPercent = Math.min(0.95, dustMitigationPercent);

  const directTruckContribution = st.baselinePM10 * 0.21 * dustMitigationPercent;
  const sealsCoverage = state.retrofits.seals ? coverageFrac : 0;
  const roadDustContribution = st.baselinePM10 * 0.29 * (sealsCoverage * 0.40);
  
  const optPM10 = Math.max(25, st.baselinePM10 - directTruckContribution - roadDustContribution);
  const currentAQI = Math.round(pm10ToAQI(optPM10));

  // Position popover based on station coordinates
  const popover = document.getElementById("mapPopover");
  document.getElementById("popoverNodeName").innerText = st.name;
  document.getElementById("popoverTraffic").innerText = st.trafficDensity;
  document.getElementById("popoverBasePM").innerText = `${st.baselinePM10} µg/m³`;
  document.getElementById("popoverOptPM").innerText = `${Math.round(optPM10)} µg/m³`;
  
  const aqiValEl = document.getElementById("popoverAQI");
  aqiValEl.innerText = currentAQI;
  if (currentAQI <= 100) {
    aqiValEl.className = "text-mono text-cyan";
  } else if (currentAQI <= 200) {
    aqiValEl.className = "text-mono text-green";
  } else if (currentAQI <= 300) {
    aqiValEl.className = "text-mono text-amber";
  } else {
    aqiValEl.className = "text-mono text-red";
  }

  // Display popover
  popover.classList.add("visible");
}

// -------------------------------------------------------------
// 5. Canvas Animation System (Dust Cloud Simulation)
// -------------------------------------------------------------

function initCanvas() {
  canvas = document.getElementById("dustCanvas");
  ctx = canvas.getContext("2d");
  resizeCanvas();

  // Populate initial particles
  for (let i = 0; i < 40; i++) {
    particles.push(createParticle(true));
  }

  // Start loop
  animate();
}

function resizeCanvas() {
  const panel = document.getElementById("truckViewPanel");
  canvas.width = panel.clientWidth;
  canvas.height = panel.clientHeight;
}

function createParticle(randomX = false) {
  // Emitters are positioned relative to the SVG layout (width 650, height 300)
  // Scaling factors:
  const scaleX = canvas.width / 650;
  const scaleY = canvas.height / 300;

  // Baseline emitter positions
  // Bed top: x = 210 to 525, y = 95
  // Bed rear tailgate: x = 525, y = 95 to 215
  
  const isTopEmitter = Math.random() > 0.4;
  let px, py, pvx, pvy, psize, plife, pmaxLife, ptype;

  if (isTopEmitter) {
    // Emissions from cargo pile top
    px = randomX ? (210 + Math.random() * 315) : 210;
    py = 95;
    pvx = 1.5 + Math.random() * 3.5; // blows to the right
    pvy = -0.5 - Math.random() * 1.5; // floats slightly up
    psize = 1.5 + Math.random() * 3.5;
    pmaxLife = 50 + Math.random() * 60;
    ptype = "top";
  } else {
    // Emissions leaking from the tailgate cracks
    px = 525;
    py = 95 + Math.random() * 120;
    pvx = 2.0 + Math.random() * 4.0;
    pvy = -0.2 + Math.random() * 1.0;
    psize = 1.0 + Math.random() * 2.5;
    pmaxLife = 40 + Math.random() * 50;
    ptype = "tail";
  }

  // Scale vectors
  return {
    x: px * scaleX,
    y: py * scaleY,
    vx: pvx * scaleX,
    vy: pvy * scaleY,
    size: psize,
    alpha: 0.6 + Math.random() * 0.4,
    life: 0,
    maxLife: pmaxLife,
    type: ptype
  };
}

function animate() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const scaleX = canvas.width / 650;
  const scaleY = canvas.height / 300;

  // Particle emission controls based on active retrofits
  let topEmissionProbability = 0.9;  // base emission probability per tick
  let tailEmissionProbability = 0.6;

  if (state.retrofits.tarpaulin) {
    topEmissionProbability = 0.02; // tarp seals 95% of top
  }
  if (state.retrofits.seals) {
    tailEmissionProbability = 0.01; // tailgate seals block 98% of rear cracks
  }
  if (state.retrofits.misting) {
    // misting dampens dust, reducing overall emission probability
    topEmissionProbability *= 0.2;
    tailEmissionProbability *= 0.2;
  }

  // Generate new particles
  if (Math.random() < topEmissionProbability) {
    particles.push(createParticle(false));
  }
  if (Math.random() < tailEmissionProbability) {
    const p = createParticle(false);
    p.type = "tail";
    p.x = 525 * scaleX; // Force tail emitter start
    particles.push(p);
  }

  // Add spray particles if misting is active
  if (state.retrofits.misting && Math.random() < 0.8) {
    // Misting nozzles located at x = 220, 310, 400, 490, spray downwards
    const nozzles = [220, 310, 400, 490];
    const chosenNoz = nozzles[Math.floor(Math.random() * nozzles.length)];
    particles.push({
      x: (chosenNoz + (Math.random() * 10 - 5)) * scaleX,
      y: 100 * scaleY,
      vx: (Math.random() * 0.8 - 0.4) * scaleX,
      vy: (1.5 + Math.random() * 2.0) * scaleY,
      size: 1.0 + Math.random() * 2.0,
      alpha: 0.5,
      life: 0,
      maxLife: 20 + Math.random() * 15,
      type: "mist"
    });
  }

  // Draw and update particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life++;

    // Apply wind forces / drag
    p.x += p.vx;
    p.y += p.vy;

    // Aerodynamics drag reduction modifies particle trajectory behind tailgate (swirling vs laminar)
    if (p.x > 525 * scaleX && p.type === "tail") {
      if (!state.retrofits.aerodynamics) {
        // Turbulent swirl back draft (circular velocity perturbation)
        p.vy += Math.sin(p.life * 0.2) * 0.3 * scaleY;
        p.vx -= 0.05 * scaleX; // slow down in draft vacuum
      } else {
        // Linear sweep (laminar flow vents dust straight out and down)
        p.vy += 0.05 * scaleY;
        p.vx += 0.08 * scaleX;
      }
    }

    // Fade out
    const lifeRatio = p.life / p.maxLife;
    p.alpha = Math.max(0, (1 - lifeRatio) * (p.type === "mist" ? 0.4 : 0.7));

    // Draw particle
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 + lifeRatio * 1.5), 0, Math.PI * 2);
    
    if (p.type === "mist") {
      ctx.fillStyle = `rgba(6, 182, 212, ${p.alpha})`; // Cyan mist
    } else {
      // Dust particles change from dark charcoal (inside cargo) to lighter tan/amber (outside)
      const color = p.life > 10 ? `rgba(245, 158, 11, ${p.alpha})` : `rgba(45, 34, 24, ${p.alpha})`;
      ctx.fillStyle = color;
    }
    ctx.fill();

    // Remove dead particles
    if (p.life >= p.maxLife || p.x > canvas.width || p.y > canvas.height) {
      particles.splice(i, 1);
    }
  }

  // Draw vortex waves behind truck if aerodynamics are unoptimized (high turbulence)
  if (!state.retrofits.aerodynamics && Math.random() < 0.15) {
    drawTurbulentFlowLine();
  }

  animationId = requestAnimationFrame(animate);
}

function drawTurbulentFlowLine() {
  const scaleX = canvas.width / 650;
  const scaleY = canvas.height / 300;

  ctx.beginPath();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.05)";
  ctx.lineWidth = 1;
  let curX = 535 * scaleX;
  let curY = (120 + Math.random() * 80) * scaleY;
  ctx.moveTo(curX, curY);

  for (let i = 0; i < 15; i++) {
    curX += 8 * scaleX;
    curY += Math.sin(i * 0.8) * 12 * scaleY;
    ctx.lineTo(curX, curY);
  }
  ctx.stroke();
}

// -------------------------------------------------------------
// 6. IoT Telematics Log Streamer
// -------------------------------------------------------------

function startIoTStream() {
  const terminal = document.getElementById("terminalConsole");
  const truckIDs = ["CG-07-ZN-8812", "CG-04-MT-2311", "CG-08-X-0419", "CG-07-D-9904", "CG-04-LM-5021"];
  const corridors = [
    "Siltara -> Tatibandh (NH-53)", 
    "Tatibandh -> BSP Gate", 
    "Urla Industrial -> NH-53 Bypass",
    "BSP Slag Yard -> Charoda Bypass"
  ];

  setInterval(() => {
    // Generate new fake log line
    const timeStr = new Date().toLocaleTimeString();
    const truck = truckIDs[Math.floor(Math.random() * truckIDs.length)];
    const route = corridors[Math.floor(Math.random() * corridors.length)];
    
    // Calculate telemetry based on current dashboard retrofits state
    const isRetrofitted = state.fleetCoverage > Math.random() * 100;
    
    let coverText = "Cover: OPEN";
    let mistText = "Mist: OFF";
    let pmVal = Math.round(180 + Math.random() * 90); // raw dirty dumper PM10 outlet
    let tag = `<span class="terminal-tag warning">WARN</span>`;

    if (isRetrofitted) {
      // Retrofitted truck reflects the mock options
      const tarpAct = state.retrofits.tarpaulin;
      const sealsAct = state.retrofits.seals;
      const mistAct = state.retrofits.misting;
      
      coverText = tarpAct ? "Cover: SEALED" : "Cover: OPEN";
      mistText = mistAct ? "Mist: ACTIVE" : "Mist: OFF";
      
      let mitigation = 0;
      if (tarpAct) mitigation += 0.45;
      if (sealsAct) mitigation += 0.20;
      if (mistAct) mitigation += 0.25;
      if (state.retrofits.aerodynamics) mitigation += 0.10;
      
      pmVal = Math.round(Math.max(12, pmVal * (1 - mitigation)));
      if (mitigation >= 0.70) {
        tag = `<span class="terminal-tag">SAFE</span>`;
      }
    } else {
      // 10% chance of yard sprinkling
      if (state.preTransitMoisture > 40) {
        pmVal = Math.round(pmVal * 0.75);
      }
    }

    const logMsg = `${tag} <strong>${truck}</strong> | ${route} | ${coverText} | ${mistText} | Outlet PM: <span class="text-mono ${pmVal > 80 ? 'text-amber' : 'text-cyan'}">${pmVal} μg/m³</span>`;

    const line = document.createElement("div");
    line.className = "terminal-line";
    line.innerHTML = `
      <span class="terminal-time">[${timeStr}]</span>
      <span class="terminal-msg">${logMsg}</span>
    `;

    terminal.appendChild(line);
    
    // Cap log entries size
    if (terminal.childNodes.length > 25) {
      terminal.removeChild(terminal.firstChild);
    }
    
    // Auto-scroll
    terminal.scrollTop = terminal.scrollHeight;
  }, 1800);
}
