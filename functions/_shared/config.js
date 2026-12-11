/**
 * Inline product catalog, site config, and coupon definitions.
 * No filesystem reads — everything is embedded for Cloudflare Workers runtime.
 */

export const site = {
  brandName: 'Gate Saviour',
  storeTitle: 'Gate Saviour — GATE CSE 2027 Digital Resource Store',
  sellerName: 'Gate Saviour Academic Press',
  storeSubtitle: 'IIT Madras GATE 2027 Syllabus-Aligned PYQ Masterbooks & Priority Reference PDFs',
  currency: 'INR',
  currencySymbol: '₹',
  maxPriceInr: 236,
  supportEmail: 'gateinstasupport@gmail.com',
  supportPhone: '8419944021',
  publishedDate: '29 November 2026',
  language: 'English',
  deliverySummary: 'Download to your device, instantly after payment',
  accessSummary: 'Lifetime access — download anytime from My Purchases'
};

export const products = [
  {
    id: 'priority-tables-blueprint',
    slug: 'gate-cse-2027-priority-tables-master-blueprint',
    fileName: 'Priority Tables_final.pdf',
    b2ObjectKey: 'Priority Tables_final.pdf',
    title: 'GATE CSE 2027 \u2013 Master Blueprint & Topic Priority Matrix (1987\u20132026)',
    shortTitle: 'Topic Weightage & Priority Matrix',
    category: 'Syllabus & Priority Reference',
    priceInr: 19,
    pages: 8,
    sizeLabel: '287 KB',
    yearRange: '1987\u20132026',
    questionCount: '3,508 Qs Analyzed',
    modernQuestionCount: '1,785 Modern Qs Analyzed',
    coverImage: '/covers/priority-tables.jpg',
    publishedDate: '29 November 2026',
    badges: ['Instant access', 'Razorpay Secure', '8 Pages \u00b7 PDF'],
    summary: 'Official IIT Madras GATE 2027 CS & GA syllabus plus complete subject weightage, mark distribution, 5-year trends, and topic priority tables in one compact reference.',
    lead: 'Built as a concise planning companion for GATE CSE 2027 aspirants. Pairs the official IIT Madras syllabus pages with 5 pages of exact subject and topic priority matrices from 1987\u20132026 data.',
    howBuilt: [
      'Pages 1\u20133 reproduce the complete official IIT Madras GATE 2027 CS (Sections 1\u201310) and General Aptitude (Sections 1\u20134) syllabus.',
      'Pages 4\u20138 compile exact question counts, modern CBT marks, 5-year question counts (2021\u20132026), latest appearance year, and priority tiers.',
      'Covers Part 1 (General Aptitude), Part 2 (Engineering Mathematics), and Part 3 (all 9 Core Computer Science subjects).',
      'Compact 8-page PDF designed for quick printing or desktop reference alongside daily study.'
    ],
    whatsInside: [
      'Part 1 Matrix: General Aptitude across 4 sections and 13 sub-topics (536 total questions analyzed)',
      'Part 2 Matrix: Engineering Mathematics across 4 areas and 14 sub-topics (595 total questions analyzed)',
      'Part 3 Matrix: All 9 Core CS subjects and 45+ sub-topics ranked by modern marks (2,377 total questions analyzed)',
      'Priority tier tags: Essential (High Yield), Core / Regular, Occasional, and Earlier Only'
    ],
    tableHeading: 'Blueprint Scope Covered in 8 Pages',
    tableHeaders: ['Part', 'Modern Qs (2014\u201326)', 'Modern Marks', 'Total Qs Analyzed', 'Scope'],
    tableRows: [
      ['Official IIT Madras Syllabus', '\u2013', '\u2013', 'CS + GA', 'Pages 1\u20133'],
      ['Part 1: General Aptitude Matrix', '496', '615', '536', 'Page 4'],
      ['Part 2: Engineering Mathematics Matrix', '265', '378', '595', 'Page 5'],
      ['Part 3: Core Computer Science Matrix', '1,024', '1,517', '2,377', 'Pages 6\u20138']
    ]
  },
  {
    id: 'general-aptitude-masterbook',
    slug: 'gate-cse-2027-general-aptitude-masterbook',
    fileName: 'z-General-Aptitude_final.pdf',
    b2ObjectKey: 'z-General-Aptitude_final.pdf',
    title: 'GATE CSE 2027 \u2013 General Aptitude Master Question Bank (2010\u20132026)',
    shortTitle: 'General Aptitude Master PYQ Reference',
    category: 'Section GA \u00b7 General Aptitude',
    priceInr: 59,
    pages: 174,
    sizeLabel: '16.3 MB',
    yearRange: '2010\u20132026',
    questionCount: '536 Questions',
    modernQuestionCount: '496 Modern Qs (615 Marks)',
    coverImage: '/covers/general-aptitude.jpg',
    previewPages: [
      { src: '/previews/general-aptitude/page-1.jpg', pageLabel: 'Page 61', title: 'Quantitative · Mensuration & Geometry (with Diagrams)' },
      { src: '/previews/general-aptitude/page-2.jpg', pageLabel: 'Page 104', title: 'Verbal · Passage Reading & Basic Grammar' },
      { src: '/previews/general-aptitude/page-3.jpg', pageLabel: 'Page 138', title: 'Analytical · Verbal & Logical Reasoning' },
      { src: '/previews/general-aptitude/page-4.jpg', pageLabel: 'Page 163', title: 'Spatial · Paper Folding & Shape Transformation' }
    ],
    publishedDate: '29 November 2026',
    badges: ['Instant access', 'Razorpay Secure', '174 Pages \u00b7 PDF'],
    summary: 'Complete General Aptitude PYQ bank covering Quantitative, Verbal, Analytical, and Spatial Aptitude in strict topic priority order with shortcuts and official keys.',
    lead: 'Targets the guaranteed 15-mark General Aptitude section across GATE papers. Organizes 536 official questions from 2010 to 2026 by topic yield so high-frequency areas come first.',
    howBuilt: [
      'Aligned directly with the official IIT Madras GATE 2027 General Aptitude syllabus.',
      'Separates Modern CBT Era papers (2014\u20132026) from earlier 2010\u20132013 questions.',
      'Verified from Gate-Overflow Vol. 1 (Sections 8\u201311) and official GATE answer keys.',
      'Includes shortcut formulas and pattern toolkits ahead of each topic question block.'
    ],
    whatsInside: [
      'Quantitative Aptitude: 213 modern questions (276 marks) \u00b7 232 total questions (44.9% share)',
      'Verbal Aptitude: 135 modern questions (154 marks) \u00b7 154 total questions (25.0% share)',
      'Analytical Aptitude: 102 modern questions (127 marks) \u00b7 104 total questions (20.7% share)',
      'Spatial Aptitude: 46 modern questions (58 marks) \u00b7 46 total questions (9.4% share)',
      'Sub-topic frequency breakdown including Data Interpretation, Logic, Vocabulary, and Paper Folding'
    ],
    tableHeading: 'General Aptitude Section Breakdown Included',
    tableHeaders: ['Section', 'Modern Qs (2014\u201326)', 'Modern Marks', 'Total Qs (2010\u201326)', 'Mark Share'],
    tableRows: [
      ['Quantitative Aptitude', '213', '276', '232', '44.9%'],
      ['Verbal Aptitude', '135', '154', '154', '25.0%'],
      ['Analytical Aptitude', '102', '127', '104', '20.7%'],
      ['Spatial Aptitude', '46', '58', '46', '9.4%']
    ]
  },
  {
    id: 'engineering-maths-masterbook',
    slug: 'gate-cse-2027-engineering-mathematics-masterbook',
    fileName: 'z-Maths_final.pdf',
    b2ObjectKey: 'z-Maths_final.pdf',
    title: 'GATE CSE 2027 \u2013 Engineering Mathematics Master Question Bank (1987\u20132026)',
    shortTitle: 'Engineering Mathematics Master PYQ Reference',
    category: 'Section 1 \u00b7 Engineering Mathematics',
    priceInr: 69,
    pages: 163,
    sizeLabel: '12.8 MB',
    yearRange: '1987\u20132026',
    questionCount: '585 Questions',
    modernQuestionCount: '255 Modern Qs (362 Marks)',
    coverImage: '/covers/engineering-maths.jpg',
    previewPages: [
      { src: '/previews/engineering-maths/page-1.jpg', pageLabel: 'Page 32', title: 'Discrete Math · Set Theory, Functions & Relations' },
      { src: '/previews/engineering-maths/page-2.jpg', pageLabel: 'Page 103', title: 'Probability & Statistics · Distributions' },
      { src: '/previews/engineering-maths/page-3.jpg', pageLabel: 'Page 130', title: 'Linear Algebra · Matrices & Linear Equations' },
      { src: '/previews/engineering-maths/page-4.jpg', pageLabel: 'Page 159', title: 'Calculus · Maxima, Minima & Mean Value Theorem' }
    ],
    publishedDate: '29 November 2026',
    badges: ['Instant access', 'Razorpay Secure', '163 Pages \u00b7 PDF'],
    summary: 'Pure CSE & IT Engineering Mathematics question bank covering Discrete Mathematics, Probability & Statistics, Linear Algebra, and Calculus with core formula toolkits.',
    lead: 'Focused strictly on Section 1 for GATE Computer Science & IT aspirants. Combines topic-wise weightage matrices with 585 past-year questions arranged by modern exam mark share.',
    howBuilt: [
      'Begins with the official IIT Madras GATE 2027 syllabus reference and Section 1 weightage matrix.',
      'Separates Discrete Mathematics, Probability & Statistics, Linear Algebra, and Calculus by priority rank.',
      'Verified from Gate-Overflow Vol. 1 (Section 1) and official GATE papers from 1987 through 2026.',
      'Prefixes each topic block with concise core formulas, theorems, and problem-solving shortcuts.'
    ],
    whatsInside: [
      'Discrete Mathematics: 122 modern questions (178 marks) \u00b7 347 total questions (49.2% share)',
      'Probability & Statistics: 46 modern questions (71 marks) \u00b7 72 total questions (18.5% share)',
      'Linear Algebra: 50 modern questions (64 marks) \u00b7 102 total questions (16.7% share)',
      'Calculus: 37 modern questions (49 marks) \u00b7 64 total questions (12.8% share)',
      'Core formula toolkits prefixed to each major topic block'
    ],
    tableHeading: 'Mathematics Section Breakdown Included',
    tableHeaders: ['Area', 'Modern Qs (2014\u201326)', 'Modern Marks', 'Total Qs (1987\u201326)', 'Mark Share'],
    tableRows: [
      ['Discrete Mathematics', '122', '178', '347', '49.2%'],
      ['Probability & Statistics', '46', '71', '72', '18.5%'],
      ['Linear Algebra', '50', '64', '102', '16.7%'],
      ['Calculus', '37', '49', '64', '12.8%']
    ]
  },
  {
    id: 'core-cs-masterbook',
    slug: 'gate-cse-2027-core-computer-science-masterbook',
    fileName: 'z-core-cs_final.pdf',
    b2ObjectKey: 'z-core-cs_final.pdf',
    title: 'GATE CSE 2027 \u2013 Core Computer Science Master Question Bank (1987\u20132026)',
    shortTitle: 'Core Computer Science Master PYQ Reference',
    category: 'Core Technical Subjects (Sections 2\u201310)',
    priceInr: 89,
    pages: 793,
    sizeLabel: '74.3 MB',
    yearRange: '1987\u20132026',
    questionCount: '2,362 Questions',
    modernQuestionCount: '1,009 Modern Qs (1,496 Marks)',
    coverImage: '/covers/core-cs.jpg',
    previewPages: [
      { src: '/previews/core-cs/page-1.jpg', pageLabel: 'Page 239', title: 'Operating Systems · Page Replacement & Virtual Memory' },
      { src: '/previews/core-cs/page-2.jpg', pageLabel: 'Page 358', title: 'Theory of Computation · Regular & CFLs' },
      { src: '/previews/core-cs/page-3.jpg', pageLabel: 'Page 533', title: 'Computer Networks · Sockets, UDP & Layering Toolkit' },
      { src: '/previews/core-cs/page-4.jpg', pageLabel: 'Page 589', title: 'COA · Instruction Pipelining & Hazards' }
    ],
    publishedDate: '29 November 2026',
    badges: ['Instant access', 'Razorpay Secure', '793 Pages \u00b7 PDF'],
    summary: 'Complete Pure CSE & IT technical question bank across all 9 core Computer Science subjects, sorted in strict topic priority order with formula toolkits and official keys.',
    lead: 'Covers Sections 2 through 10 of the official IIT Madras GATE 2027 syllabus using Pure CSE & IT papers from 1987 to 2026. Every subject and chapter is ordered by modern exam weightage rather than textbook sequence.',
    howBuilt: [
      'Includes the official IIT Madras GATE 2027 Computer Science syllabus reference on the opening pages.',
      'Ranks all 9 core subjects by Modern CBT-era marks (2014\u20132026) and includes 5-year frequency trends (2021\u20132026).',
      'Cross-referenced against Gate-Overflow Vol. 2 and official GATE answer keys across 2,362 questions.',
      'Formatted as clean visual block cards separating Modern CBT-era questions (2014\u20132026) from earlier classical questions (1987\u20132013).'
    ],
    whatsInside: [
      'Programming & Data Structures: 155 modern questions (222 marks) \u00b7 334 total questions',
      'Algorithms: 130 modern questions (203 marks) \u00b7 313 total questions',
      'Operating Systems: 114 modern questions (172 marks) \u00b7 305 total questions',
      'Theory of Computation: 110 modern questions (166 marks) \u00b7 256 total questions',
      'Databases (DBMS): 111 modern questions (161 marks) \u00b7 249 total questions',
      'Computer Networks, COA, Digital Logic & Compiler Design: complete topic-priority toolkits and official keys'
    ],
    tableHeading: 'Subject Coverage & Weightage Included',
    tableHeaders: ['Subject', 'Modern Qs (2014\u201326)', 'Modern Marks', 'Total Qs (1987\u201326)', 'Mark Share'],
    tableRows: [
      ['Programming & Data Structures', '155', '222', '334', '14.8%'],
      ['Algorithms', '130', '203', '313', '13.6%'],
      ['Operating Systems', '114', '172', '305', '11.5%'],
      ['Theory of Computation', '110', '166', '256', '11.1%'],
      ['Databases (DBMS)', '111', '161', '249', '10.8%'],
      ['Computer Networks', '111', '159', '172', '10.6%'],
      ['Computer Organization & Architecture', '96', '150', '220', '10.0%'],
      ['Digital Logic', '96', '136', '279', '9.1%'],
      ['Compiler Design', '86', '127', '234', '8.5%']
    ]
  },
  {
    id: 'complete-masterbook',
    slug: 'gate-cse-2027-complete-master-book',
    fileName: 'GATE CSE 2027 \u2014 All 4 PDFs Bundle',
    b2ObjectKey: null,
    isBundle: true,
    bonusDriveAccess: true,
    bonusDriveFolderId: '1g7Tzcx9FejF4wJIy4joYOFkRNDyQR6M1',
    bonusDriveUrl: 'https://drive.google.com/drive/folders/1g7Tzcx9FejF4wJIy4joYOFkRNDyQR6M1?usp=drive_link',
    bundleProductIds: [
      'priority-tables-blueprint',
      'general-aptitude-masterbook',
      'engineering-maths-masterbook',
      'core-cs-masterbook'
    ],
    title: 'GATE CSE 2027 \u2013 The Complete Master Book (Combined Volumes 1\u20134)',
    shortTitle: 'The Complete Master Book (All 4 PDFs)',
    category: 'Combined Edition \u00b7 Volumes 1\u20134',
    priceInr: 198,
    pages: 1138,
    sizeLabel: '103.7 MB (4 PDFs)',
    yearRange: '1987\u20132026',
    questionCount: '3,500+ Qs & Matrix',
    modernQuestionCount: '1,760+ Modern Qs',
    coverImage: '/covers/complete-masterbook.jpg',
    previewPages: [
      { src: '/previews/general-aptitude/page-2.jpg', pageLabel: 'Page 104', title: 'General Aptitude \u00b7 Verbal & Grammar PYQs' },
      { src: '/previews/engineering-maths/page-2.jpg', pageLabel: 'Page 103', title: 'Engineering Maths \u00b7 Probability Distributions' },
      { src: '/previews/core-cs/page-1.jpg', pageLabel: 'Page 239', title: 'Core CS \u00b7 OS Page Replacement & Virtual Memory' },
      { src: '/previews/core-cs/page-3.jpg', pageLabel: 'Page 533', title: 'Core CS \u00b7 Computer Networks & Layering Toolkit' }
    ],
    publishedDate: '29 November 2026',
    badges: ['All 4 PDFs Included', 'Instant access', 'Razorpay Secure', '1,138 Pages'],
    summary: 'All-in-one GATE CSE 2027 study pack combining all 4 PDFs in sequence: Topic Priority Matrix, General Aptitude, Engineering Mathematics, and Core Computer Science.',
    lead: 'Designed for aspirants who want the entire GATE CSE 2027 library in a single checkout. Immediately after payment, unlock instant download links for all 4 PDF files in your receipt and My Purchases.',
    howBuilt: [
      'Includes all four individual GATE CSE 2027 volumes in sequence without having to buy each book separately.',
      'Combines the official IIT Madras GATE 2027 CS & GA syllabus and weightage priority matrices with 3,480+ sorted PYQs.',
      'Every PYQ across General Aptitude, Engineering Mathematics, and Core CS includes official answer keys and scannable QR codes for step-by-step solutions.',
      'Unlocks individual direct download links for all 4 PDFs immediately after payment and anytime via My Purchases.'
    ],
    whatsInside: [
      '1. Topic Weightage & Priority Matrix (8 pages \u00b7 287 KB) \u2014 Official Syllabus & Priority Matrices',
      '2. General Aptitude Master PYQ Reference (174 pages \u00b7 16.3 MB) \u2014 536 Questions (2010\u20132026)',
      '3. Engineering Mathematics Master PYQ Reference (163 pages \u00b7 12.8 MB) \u2014 585 Questions (1987\u20132026)',
      '4. Core Computer Science Master PYQ Reference (793 pages \u00b7 74.3 MB) \u2014 2,362 Questions across all 9 Core Subjects'
    ],
    tableHeading: 'All 4 PDFs Included in Sequence',
    tableHeaders: ['Volume', 'Pages', 'Size', 'Questions / Scope', 'Price'],
    tableRows: [
      ['1. Topic Weightage & Priority Matrix', '8', '287 KB', '3,508 Qs Analyzed', '\u20b919'],
      ['2. General Aptitude Master PYQ Reference', '174', '16.3 MB', '536 Questions', '\u20b959'],
      ['3. Engineering Mathematics Master PYQ Reference', '163', '12.8 MB', '585 Questions', '\u20b969'],
      ['4. Core Computer Science Master PYQ Reference', '793', '74.3 MB', '2,362 Questions', '\u20b989']
    ]
  }
].sort((a, b) => a.priceInr - b.priceInr);

export const drawerProducts = [
  {
    id: 'aptitude-notes-drive',
    slug: 'general-aptitude-notes-drive',
    fileName: 'Aptitude › Quantitative Aptitude (Live Google Drive Folder)',
    b2ObjectKey: null,
    driveOnly: true,
    bonusDriveAccess: true,
    bonusDriveFolderId: '1g7Tzcx9FejF4wJIy4joYOFkRNDyQR6M1',
    bonusDriveUrl: 'https://drive.google.com/drive/folders/1g7Tzcx9FejF4wJIy4joYOFkRNDyQR6M1?usp=drive_link',
    title: 'General Aptitude Complete Notes \u2013 Live Google Drive Access',
    shortTitle: 'General Aptitude Notes (Google Drive)',
    navLabel: 'Aptitude Notes',
    category: 'Updating Period \u00b7 Google Drive Folder',
    priceInr: 78,
    pages: '3 Topics Live',
    sizeLabel: '7.4 MB Live (Updating)',
    yearRange: 'Updating Period',
    questionCount: '3 Topics Uploaded · More Coming',
    coverImage: '/covers/aptitude-notes.svg',
    publishedDate: 'Actively Updating',
    badges: ['Updating Period · 3 Topics Live', 'Google Drive Access', 'Instant Email Share', 'Razorpay Secure'],
    summary: 'Standalone Google Drive access to our handwritten General Aptitude & Quantitative notes — tailored for campus placements, competitive exams, and GATE prep without buying the full ₹99 bundle.',
    lead: 'Designed for learners who want standalone General Aptitude notes rather than the full ₹99 GATE CSE bundle. Your purchase unlocks reader access to our live-updating Google Drive folder directly on your email.',
    statusBanner: {
      badge: 'Updating Process · 3 Topics Live',
      heading: 'Drive is currently in the Updating Period',
      message: '3 Quantitative Aptitude PDFs are live in the folder right now while we work on adding upcoming topics:',
      uploadedTopics: [
        { title: '1. Ratio & Proportion (Complete Notes)', size: '3 MB', status: 'Uploaded · Live' },
        { title: '2. Percentage (Complete Notes)', size: '2.4 MB', status: 'Uploaded · Live' },
        { title: '3. Indices & Surds (Complete Notes)', size: '2 MB', status: 'Uploaded · Live' }
      ],
      upcomingNote: 'Further Aptitude topics are in progress — every new PDF added later unlocks automatically on the same Drive link.'
    },
    howBuilt: [
      'Concept-first handwritten explanations written for fast revision across placements, aptitude tests, and GATE.',
      'Step-by-step solved examples paired with quick formulas and shortcut methods.',
      'Delivered as live Google Drive reader access on your checkout email so future updates arrive automatically.'
    ],
    whatsInside: [
      'Structured Quantitative & General Aptitude concept sheets with clear visual layouts',
      'Formula toolkits and worked problems covering key question variations',
      'Automatic lifetime access to upcoming Aptitude PDFs added to the shared Drive folder'
    ]
  }
];

export const coupons = [
  {
    code: 'GATE2027',
    discountPercent: 50,
    active: true,
    featured: true,
    description: '50% promotional discount (keeps minimum payable >= \u20b91)'
  },
  {
    codeHash: '53237e792688dbd6a0fafbd51af7794bb5494b16b0f0c92118ca6fddc48f9636',
    discountPercent: 99,
    active: true,
    featured: false
  },
  {
    codeHash: 'c9662fbc20a7bc8a7d1bbaa757014b89d1330d39aba0b0c2acfceaeba0771ba8',
    discountPercent: 75,
    active: true,
    featured: false
  }
];

const COUPON_HASH_SALT = 'gs-secret-coupon-v1:';

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Resolves an active coupon by exact code or salted SHA-256 hash.
 * @param {string} rawCode
 * @returns {Promise<object|null>}
 */
export async function resolveCouponByCode(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return null;

  const direct = coupons.find(
    c => c.active === true && typeof c.code === 'string' && c.code.toUpperCase() === code
  );
  if (direct) return direct;

  const hashed = coupons.filter(c => c.active === true && typeof c.codeHash === 'string');
  if (!hashed.length) return null;

  const candidateDigest = await sha256Hex(`${COUPON_HASH_SALT}${code}`);
  return hashed.find(c => c.codeHash === candidateDigest) || null;
}

/**
 * Returns the first active featured coupon for storefront display.
 * @returns {object|null}
 */
export function getFeaturedCoupon() {
  return coupons.find(c => c.active === true && c.featured === true && Number(c.discountPercent) > 0) || null;
}

/**
 * Computes discounted INR pricing for a base price and coupon definition.
 * Enforces a minimum payable amount of ₹1.
 * @param {number} priceInr
 * @param {object|null} coupon
 * @returns {{ originalInr: number, discountInr: number, finalInr: number, discountPercent: number }}
 */
export function calculateCouponDiscount(priceInr, coupon) {
  const base = Number(priceInr || 0);
  if (!coupon || coupon.active !== true) {
    return { originalInr: base, discountInr: 0, finalInr: base, discountPercent: 0 };
  }
  const percent = Number(coupon.discountPercent || 0);
  const rawDiscount = Math.floor((base * percent) / 100);
  const finalInr = Math.max(1, base - rawDiscount);
  return {
    originalInr: base,
    discountInr: base - finalInr,
    finalInr,
    discountPercent: percent
  };
}

function firstNonEmptyEnv(env, keys) {
  for (const key of keys) {
    const val = String((env && env[key]) || '').trim();
    if (val) return val;
  }
  return '';
}

/**
 * Resolves Razorpay credentials from Cloudflare env bindings, supporting both
 * standard RAZORPAY_KEY_* names and LIVE_API_KEY / LIVE_KEY_SECRET aliases.
 * @param {object} env - Cloudflare Workers env bindings
 * @returns {{ keyId: string, keySecret: string }}
 */
export function resolveRazorpayCredentials(env) {
  return {
    keyId: firstNonEmptyEnv(env, ['RAZORPAY_KEY_ID', 'LIVE_API_KEY', 'RAZORPAY_API_KEY']),
    keySecret: firstNonEmptyEnv(env, ['RAZORPAY_KEY_SECRET', 'LIVE_KEY_SECRET', 'RAZORPAY_API_SECRET'])
  };
}

/**
 * Resolves the checkout gateway mode from environment variables.
 * Fails closed: if Razorpay keys are absent and demo is not explicitly allowed, checkout is disabled.
 * @param {object} env - Cloudflare Workers env bindings
 * @returns {'razorpay'|'demo'|'unconfigured'}
 */
export function resolveGatewayMode(env) {
  const { keyId, keySecret } = resolveRazorpayCredentials(env);
  if (keyId && keySecret) return 'razorpay';
  if (String(env?.ALLOW_DEMO_MODE || '').trim() === 'true' && String(env?.ENVIRONMENT || '').trim() !== 'production') {
    return 'demo';
  }
  return 'unconfigured';
}

/**
 * Finds a product by its slug.
 * @param {string} slug
 * @returns {object|undefined}
 */
export function findProductBySlug(slug) {
  return products.find(p => p.slug === slug) || drawerProducts.find(p => p.slug === slug);
}

/**
 * Finds a product by its id.
 * @param {string} id
 * @returns {object|undefined}
 */
export function findProductById(id) {
  return products.find(p => p.id === id) || drawerProducts.find(p => p.id === id);
}

/**
 * Resolves all individual downloadable PDF product records for a product or bundle.
 * Preserves the exact sequence defined in bundleProductIds.
 * @param {object|undefined} product
 * @returns {object[]}
 */
export function resolveDownloadableProducts(product) {
  if (!product) return [];
  if (Array.isArray(product.bundleProductIds) && product.bundleProductIds.length > 0) {
    return product.bundleProductIds
      .map(id => findProductById(id))
      .filter(p => Boolean(p && p.b2ObjectKey));
  }
  return product.b2ObjectKey ? [product] : [];
}

/**
 * Checks whether a paid order grants download access to the requested product PDF.
 * @param {object|null} order
 * @param {object|undefined} requestedProduct
 * @returns {boolean}
 */
export function isOrderEntitledToProduct(order, requestedProduct) {
  if (!order || order.status !== 'paid' || !requestedProduct || !requestedProduct.b2ObjectKey) {
    return false;
  }
  if (order.productId === requestedProduct.id) return true;
  const orderedProduct = findProductById(order.productId);
  return resolveDownloadableProducts(orderedProduct).some(p => p.id === requestedProduct.id);
}
