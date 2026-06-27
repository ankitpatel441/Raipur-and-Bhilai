// Raipur-Bhilai Heavy Vehicle Dust Mitigation Dashboard Data
const DUST_MITIGATION_DATA = {
  // Real-world air quality monitoring stations in Raipur-Bhilai region
  stations: [
    {
      id: "siltara",
      name: "Siltara Industrial Area (Raipur)",
      lat: 21.3622,
      lng: 81.6841,
      baselinePM10: 295, // µg/m³
      baselineAQI: 310, // Very Poor
      trafficDensity: "High (Mining & Steel Dumpers)",
      dailyTruckVolume: 3200
    },
    {
      id: "urla",
      name: "Urla Industrial Area (Raipur)",
      lat: 21.2985,
      lng: 81.6033,
      baselinePM10: 240,
      baselineAQI: 260, // Poor
      trafficDensity: "Extremely High (Industrial Logistics)",
      dailyTruckVolume: 3800
    },
    {
      id: "tatibandh",
      name: "Tatibandh Junction (Raipur NH-53)",
      lat: 21.2581,
      lng: 81.5694,
      baselinePM10: 280,
      baselineAQI: 290, // Poor
      trafficDensity: "Choked (Transit Intersection)",
      dailyTruckVolume: 4200
    },
    {
      id: "charoda",
      name: "Charoda Highway Corridor (Durg-Bhilai)",
      lat: 21.2185,
      lng: 81.4589,
      baselinePM10: 190,
      baselineAQI: 210, // Poor
      trafficDensity: "Medium-High (Intercity Transit)",
      dailyTruckVolume: 2100
    },
    {
      id: "bsp_yard",
      name: "Bhilai Steel Plant Dumper Gate",
      lat: 21.1894,
      lng: 81.3986,
      baselinePM10: 220,
      baselineAQI: 240, // Poor
      trafficDensity: "High (Raw Material & Slag Transport)",
      dailyTruckVolume: 2900
    }
  ],

  // Source Apportionment for Ambient PM10 in Raipur-Bhilai corridor
  sourceApportionment: [
    { value: 29, name: "Road Dust Resuspension" },
    { value: 21, name: "Heavy Vehicle Fugitive Cargo Dust" },
    { value: 18, name: "Industrial Stack Emissions" },
    { value: 14, name: "Secondary Aerosols (Chemical)" },
    { value: 8, name: "Heavy Vehicle Diesel Exhaust" },
    { value: 10, name: "Others (Waste burning, domestic, construction)" }
  ],

  // Optimization components
  components: {
    tarpaulin: {
      id: "tarpaulin",
      name: "Smart Retractable Tarpaulin (Smart-PRT)",
      description: "Automated, tension-monitored cover system sealing the top bed completely.",
      material: "900 GSM PVC-coated high-tenacity polyester. Tear strength >420 N, UV stable.",
      mechanism: "Dual-motor motorized roll system. Closed-loop tension control dynamically adjusts to highway crosswinds using load cells.",
      costINR: 45000,
      mitigationRate: 0.45 // 45% reduction in top-blown dust
    },
    seals: {
      id: "seals",
      name: "EPDM Double-Lip Tailgate Seals",
      description: "Heavy-duty rubber weather seals closing all tail gate gaps.",
      material: "High-grade extruded EPDM rubber with steel core insert, dual-lip profile.",
      mechanism: "Mechanically fastened compression seals that fill the 5–15mm gaps at the rear hatch, preventing dry particles and wet slurry seepage.",
      costINR: 8500,
      mitigationRate: 0.20 // 20% reduction in rear seepage
    },
    misting: {
      id: "misting",
      name: "IoT Electrostatic Mist Spray (EMS)",
      description: "Smart micro-sprinklers applying charged water droplets to bind dust.",
      material: "High-pressure stainless steel tubing (Grade 316), brass-induction charging nozzles.",
      mechanism: "A 70-bar pump atomizes water to 10-30 micron droplets with a positive electrostatic charge. The mist binds to negatively charged dust particles (PM10), causing rapid settlement on the bed. Monitored via internal optical dust density sensors.",
      costINR: 35000,
      mitigationRate: 0.25 // 25% reduction in internal dry cargo turbulence
    },
    aerodynamics: {
      id: "aerodynamics",
      name: "Active Aerodynamic Wake Diffusers",
      description: "Spoiler flaps disrupting the low-pressure pocket behind the dumper.",
      material: "Recycled carbon fiber reinforced polymer (CFRP) panels.",
      mechanism: "Bending and venting rear panels that channel high-velocity air into the vacuum zone at the back of the moving truck. This prevents the suction effect that pulls dust out of cargo cracks, while reducing aerodynamic drag by 7%.",
      costINR: 12000,
      mitigationRate: 0.10 // 10% reduction in drag-induced dust plumes
    }
  },

  // Regional constants for math modeling
  metrics: {
    totalFleetSize: 12000, // active dumpers in Raipur-Bhilai corridor
    baselineFugitiveDustTonsPerDay: 180, // Tons of PM10 emitted from truck beds daily
    averagePayloadTons: 25,
    averageSpillageRate: 0.0015, // 0.15% cargo lost via wind/spillage without systems
    cargoCostPerTon: 4200, // INR (average for coal, limestone, iron ore, slag)
    averageTripsPerDay: 3,
    fuelCostPerLiter: 95, // INR
    averageFuelLitersPerDay: 85, // Average dumper fuel consumption per day
    aerodynamicFuelSavingPercent: 0.025, // 2.5% fuel saving when diffusers are active
    waterUsageLitersPerTruckTrip: 45 // 45L used by Misting system per trip
  }
};
