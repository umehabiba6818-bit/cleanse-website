/* Before & After gallery: the photos for each category.
 *
 * HOW TO ADD PHOTOS
 *  1. Put the two images in /public/images/before-after/<category>/  (for example kitchen/oven-before.jpg
 *     and kitchen/oven-after.jpg). Use the same size and angle for both photos of a pair.
 *  2. Add one entry to that category's "items" list below:
 *       { caption: 'Oven', before: '/images/before-after/kitchen/oven-before.jpg',
 *         after: '/images/before-after/kitchen/oven-after.jpg',
 *         beforeAlt: 'Oven before cleaning, with baked-on grease',
 *         afterAlt: 'Oven after cleaning, with a clean glass door' },
 *  3. Save and refresh. The row, arrows and counter update by themselves.
 *
 * Each category only ever shows its own items. Order in the list = order on the page.
 * A category with no items shows empty "coming soon" frames while showEmptySlots is true; set it to
 * false to hide empty categories on the live site until their photos are ready.
 */
window.CLEANSE_BEFORE_AFTER = {
  showEmptySlots: true,
  categories: [
    {
      id: 'kitchen',
      title: 'Kitchen Cleaning',
      items: [
        {
          caption: 'Refrigerator',
          before: '/images/before-after/kitchen-before.jpg',
          after: '/images/before-after/kitchen-after.jpg',
          beforeAlt: 'Kitchen before cleaning, with a visibly smudged refrigerator',
          afterAlt: 'Kitchen after cleaning, with a shiny stainless steel refrigerator',
        },
        {
          caption: 'Glass Stovetop Cleaning',
          before: '/images/before-after/glass-stovetop-before.jpg',
          after: '/images/before-after/glass-stovetop-after.jpg',
          beforeAlt: 'Glass-top electric stove before cleaning, covered in burnt-on residue and crumbs',
          afterAlt: 'Glass-top electric stove after cleaning, glossy black and spotless',
        },
        {
          caption: 'Gas Stovetop Cleaning',
          before: '/images/before-after/gas-stovetop-before.jpg',
          after: '/images/before-after/gas-stovetop-after.jpg',
          beforeAlt: 'White gas stovetop before cleaning, with grease and burnt food stains around the burners',
          afterAlt: 'White gas stovetop after cleaning, with clean grates and bright white surfaces',
        },
        {
          caption: 'Oven Interior Cleaning',
          before: '/images/before-after/oven-before.jpg',
          after: '/images/before-after/oven-after.jpg',
          beforeAlt: 'Oven interior before cleaning, with baked-on grease and debris on the floor',
          afterAlt: 'Oven interior after cleaning, with a shiny, grease-free floor and walls',
        },
        {
          caption: 'Refrigerator Interior Deep Clean',
          before: '/images/before-after/refrigerator-before.jpg',
          after: '/images/before-after/refrigerator-after.jpg',
          beforeAlt: 'Refrigerator interior before cleaning, with leftover food, spills and crumbs on the glass shelves',
          afterAlt: 'Empty refrigerator interior after cleaning, with clear glass shelves and bright white walls',
        },
        {
          caption: 'Kitchen Sink & Backsplash',
          before: '/images/before-after/sink-backsplash-before.jpg',
          after: '/images/before-after/sink-backsplash-after.jpg',
          beforeAlt: 'Stainless steel kitchen sink and tile backsplash before cleaning, with stains and water marks',
          afterAlt: 'Stainless steel kitchen sink and tile backsplash after cleaning, polished and streak-free',
        },
        {
          caption: 'Faucet Descaling & Polish',
          before: '/images/before-after/faucet-before.jpg',
          after: '/images/before-after/faucet-after.jpg',
          beforeAlt: 'Chrome kitchen faucet before cleaning, dull and covered in water spots',
          afterAlt: 'Chrome kitchen faucet after cleaning, polished to a mirror shine',
        },
        {
          caption: 'Kitchen Sink Cleaning',
          before: '/images/before-after/kitchen-sink-before.jpg',
          after: '/images/before-after/kitchen-sink-after.jpg',
          beforeAlt: 'Stainless steel sink before cleaning, with grime and stains in the basin',
          afterAlt: 'Stainless steel sink after cleaning, with a bright, clean basin',
        },
      ],
    },
    {
      id: 'bathroom',
      title: 'Bathroom Cleaning',
      items: [
        {
          caption: 'Bathtub',
          before: '/images/before-after/bathroom-before.jpg',
          after: '/images/before-after/bathroom-after.jpg',
          beforeAlt: 'Bathroom before cleaning, showing a stained bathtub and surrounding surfaces',
          afterAlt: 'Bathroom after cleaning, showing a freshly cleaned white bathtub and surfaces',
        },
        {
          caption: 'Shower tiles',
          before: '/images/before-after/shower-tile-before.jpg',
          after: '/images/before-after/shower-tile-after.jpg',
          beforeAlt: 'Shower wall and floor tiles before cleaning, with visible grime and staining',
          afterAlt: 'Shower wall and floor tiles after cleaning, looking bright and fresh',
        },
        {
          caption: 'Toilet & Floor Cleaning',
          before: '/images/before-after/toilet-before.jpg',
          after: '/images/before-after/toilet-after.jpg',
          beforeAlt: 'Toilet and floor before cleaning, with stains in the bowl, around the base and along the baseboards',
          afterAlt: 'Toilet and floor after cleaning, with a bright white bowl and a shiny floor',
        },
      ],
    },
    {
      id: 'bedroom',
      title: 'Bedroom Cleaning',
      items: [
        {
          caption: 'Bedroom',
          before: '/images/before-after/bedroom-before.jpg',
          after: '/images/before-after/bedroom-after.jpg',
          beforeAlt: 'Bedroom before cleaning, with unmade bedding, clothes on the floor, and a disorganized rug',
          afterAlt: 'Bedroom after cleaning, with a neatly made bed and clear floors',
        },
      ],
    },
    {
      id: 'living-room',
      title: 'Living Room Cleaning',
      items: [],
    },
    {
      id: 'other',
      title: 'Other Cleaning Services',
      items: [],
    },
  ],
};
