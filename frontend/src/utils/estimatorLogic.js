/**
 * Sri Lankan Construction Estimator Logic (Approximate 2025 Rates)
 */

export const PRICE_RATES = {
  CEMENT: 1850.0,      // per bag
  SAND: 25000.0,       // per cube
  METAL: 18000.0,      // per cube
  IRON: 350.0,         // per kg (10mm, 12mm average)
  IRON_DW: 320.0,      // per kg (6mm links / dwarf iron)
  BRICKS: 35.0,        // per piece
  BLOCKS: 85.0,        // per piece
  TILES: 3500.0,       // per sqft (Material + Labor)
  WOOD_DOOR: 65000.0,  // Jak/Teak approx per set
  WOOD_WINDOW: 45000.0, // Jak/Teak approx per set
  STAIRS_CONCRETE: 185000.0, // approx per staircase
  SANITARY_SET: 45000.0     // approx per set (Toilet/Sink average)
};

/**
 * Calculates quantities and costs based on room configurations and structural objects
 * @param {Array} rooms - Array of room objects
 * @param {Object} structural - Counts of additional elements { stairs, sanitary }
 */
export const calculateTotalEstimate = (rooms, structural = {}) => {
  let totals = {
    cement: 0,
    sand: 0,
    metal: 0,
    iron: 0,
    ironDw: 0,
    bricks: 0,
    tiles: 0,
    wood: 0,
    totalCost: 0
  };

  rooms.forEach(room => {
    const area = parseFloat(room.area) || 0;
    
    // 1. Structure (Rough estimate based on floor area)
    // Concrete/Columns/Slabs
    totals.cement += area * 0.25; // 0.25 bags per floor sqft
    totals.sand += area * 0.008;  // cubes
    totals.metal += area * 0.012; // cubes
    totals.iron += area * 2.2;    // 2.2kg per floor sqft
    totals.ironDw += area * 0.8;  // 0.8kg for links/dwarf walls

    // 2. Walls
    // Assuming 10ft height. Perimeter is roughly 4 * sqrt(area)
    const perimeter = 4 * Math.sqrt(area);
    const wallArea = perimeter * 10;
    
    if (room.wallType === 'bricks_9inch') {
      totals.bricks += wallArea * 60; // 60 bricks per wall sqft
      totals.cement += wallArea * 0.08; // mortar
    } else {
      totals.bricks += wallArea * 1.1; // 1.1 blocks per wall sqft
      totals.cement += wallArea * 0.05;
    }

    // 3. Tiles
    if (room.hasTiles) {
      totals.tiles += area;
      totals.cement += area * 0.1; // tile adhesive/cement mix
    }

    // 4. Wood
    totals.wood += (room.doors || 0) * PRICE_RATES.WOOD_DOOR;
    totals.wood += (room.windows || 0) * PRICE_RATES.WOOD_WINDOW;
  });

  // Calculate costs
  const costs = {
    cement: totals.cement * PRICE_RATES.CEMENT,
    sand: totals.sand * PRICE_RATES.SAND,
    metal: totals.metal * PRICE_RATES.METAL,
    iron: (totals.iron * PRICE_RATES.IRON) + (totals.ironDw * PRICE_RATES.IRON_DW),
    bricks: totals.bricks * (rooms[0]?.wallType === 'bricks_9inch' ? PRICE_RATES.BRICKS : PRICE_RATES.BLOCKS),
    tiles: totals.tiles * PRICE_RATES.TILES,
    wood: totals.wood,
    stairs: (structural.stairs || 0) * PRICE_RATES.STAIRS_CONCRETE,
    sanitary: (structural.sanitary || 0) * PRICE_RATES.SANITARY_SET
  };

  const grandTotal = Object.values(costs).reduce((acc, curr) => acc + curr, 0);

  return {
    quantities: {
      cement: Math.ceil(totals.cement),
      sand: totals.sand.toFixed(3),
      metal: totals.metal.toFixed(3),
      iron_total: (totals.iron + totals.ironDw).toFixed(2),
      bricks: Math.ceil(totals.bricks),
      tiles: Math.ceil(totals.tiles),
      stairs: structural.stairs || 0,
      sanitary: structural.sanitary || 0
    },
    costs,
    grandTotal
  };
};
