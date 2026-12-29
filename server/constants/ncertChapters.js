const NCERT_CHAPTERS = {
  Physics: {
    class11: [
      'Units and Measurements',
      'Motion in a Straight Line',
      'Motion in a Plane',
      'Laws of Motion',
      'Work, Energy and Power',
      'System of Particles and Rotational Motion',
      'Gravitation',
      'Mechanical Properties of Solids',
      'Mechanical Properties of Fluids',
      'Thermal Properties of Matter',
      'Thermodynamics',
      'Kinetic Theory',
      'Oscillations',
      'Waves',
    ],
    class12: [
      'Electric Charges and Fields',
      'Electrostatic Potential and Capacitance',
      'Current Electricity',
      'Moving Charges and Magnetism',
      'Magnetism and Matter',
      'Electromagnetic Induction',
      'Alternating Current',
      'Electromagnetic Waves',
      'Ray Optics and Optical Instruments',
      'Wave Optics',
      'Dual Nature of Radiation and Matter',
      'Atoms',
      'Nuclei',
      'Semiconductor Electronics',
    ],
  },
  Chemistry: {
    class11: [
      'Some Basic Concepts of Chemistry',
      'Structure of Atom',
      'Classification of Elements and Periodicity in Properties',
      'Chemical Bonding and Molecular Structure',
      'Thermodynamics',
      'Equilibrium',
      'Redox Reactions',
      'Organic Chemistry: Some Basic Principles and Techniques',
      'Hydrocarbons',
    ],
    class12: [
      'Solutions',
      'Electrochemistry',
      'Chemical Kinetics',
      'The d- and f-Block Elements',
      'Coordination Compounds',
      'Haloalkanes and Haloarenes',
      'Alcohols, Phenols and Ethers',
      'Aldehydes, Ketones and Carboxylic Acids',
      'Amines',
      'Biomolecules',
      'Principles Related to Practical Chemistry',
    ],
  },
  Mathematics: {
    class11: [
      'Sets, Relations and Functions',
      'Trigonometric Functions',
      'Complex Numbers and Quadratic Equations',
      'Linear Inequalities',
      'Permutations and Combinations',
      'Binomial Theorem',
      'Sequences and Series',
      'Straight Lines',
      'Conic Sections',
      'Introduction to Three Dimensional Geometry',
      'Limits and Derivatives',
      'Statistics',
      'Probability',
    ],
    class12: [
      'Inverse Trigonometric Functions',
      'Matrices',
      'Determinants',
      'Continuity and Differentiability',
      'Application of Derivatives',
      'Integrals',
      'Application of Integrals',
      'Differential Equations',
      'Vector Algebra',
      'Three Dimensional Geometry',
    ],
  },
  Biology: {
    class11: [
      'The Living World',
      'Biological Classification',
      'Plant Kingdom',
      'Animal Kingdom',
      'Morphology of Flowering Plants',
      'Anatomy of Flowering Plants',
      'Structural Organisation in Animals',
      'Cell: The Unit of Life',
      'Biomolecules',
      'Cell Cycle and Cell Division',
      'Photosynthesis in Higher Plants',
      'Respiration in Plants',
      'Plant Growth and Development',
      'Breathing and Exchange of Gases',
      'Body Fluids and Circulation',
      'Excretory Products and their Elimination',
      'Locomotion and Movement',
      'Neural Control and Coordination',
      'Chemical Coordination and Integration',
    ],
    class12: [
      'Sexual Reproduction in Flowering Plants',
      'Human Reproduction',
      'Reproductive Health',
      'Principles of Inheritance and Variation',
      'Molecular Basis of Inheritance',
      'Evolution',
      'Human Health and Disease',
      'Microbes in Human Welfare',
      'Biotechnology: Principles and Processes',
      'Biotechnology and its Applications',
      'Organisms and Populations',
      'Ecosystem',
      'Biodiversity and Conservation',
    ],
  },
};

function normalizeSubjectName(rawSubject = '') {
  const s = String(rawSubject).trim().toLowerCase();
  if (s.includes('phys')) return 'Physics';
  if (s.includes('chem')) return 'Chemistry';
  if (s.includes('math')) return 'Mathematics';
  if (s.includes('bio') || s.includes('botany') || s.includes('zoology')) return 'Biology';
  return 'Physics';
}

function getAllChaptersForSubject(subject) {
  const norm = normalizeSubjectName(subject);
  const group = NCERT_CHAPTERS[norm];
  if (!group) return [];
  return [...group.class11, ...group.class12];
}

// Ordered keyword rules per subject -> exact NCERT chapter name
const KEYWORD_RULES = {
  Physics: [
    ['Semiconductor Electronics', /\b(diode|zener|transistor|p-n|pn junction|logic gate|and gate|or gate|nand|nor|semiconductor|rectifier|photodiode|led)\b/i],
    ['Dual Nature of Radiation and Matter', /\b(photoelectric|stopping potential|work function|threshold frequency|de broglie|photon|einstein.*equation)\b/i],
    ['Atoms', /\b(bohr|rydberg|hydrogen spectrum|balmer|lyman|paschen|atomic radius|orbit.*electron)\b/i],
    ['Nuclei', /\b(half[- ]life|radioactive|decay constant|binding energy|fission|fusion|alpha decay|beta decay|mass defect|nuclei|nucleus)\b/i],
    ['Ray Optics and Optical Instruments', /\b(refractive index|snell|prism|focal length|convex lens|concave|mirror|total internal reflection|telescope|microscope|lens maker)\b/i],
    ['Wave Optics', /\b(young.*double slit|ydse|interference|diffraction|polarization|brewster|fringe width|coherent|huygens)\b/i],
    ['Electromagnetic Waves', /\b(displacement current|electromagnetic wave|em wave|poynting|radiation pressure|maxwell.*equation)\b/i],
    ['Alternating Current', /\b(lcr|rlc|impedance|reactance|resonance frequency|power factor|transformer|rms|alternating current|ac circuit)\b/i],
    ['Electromagnetic Induction', /\b(faraday|lenz|motional emf|self inductance|mutual inductance|eddy current|magnetic flux)\b/i],
    ['Moving Charges and Magnetism', /\b(biot[- ]savart|ampere.*law|lorentz|cyclotron|solenoid|toroid|galvanometer|moving charge|magnetic force)\b/i],
    ['Magnetism and Matter', /\b(magnetic dipole|diamagnetic|paramagnetic|ferromagnetic|curie|hysteresis|earth.*magnet|susceptibility)\b/i],
    ['Current Electricity', /\b(wheatstone|kirchhoff|potentiometer|meter bridge|drift velocity|ohm.*law|resistivity|internal resistance|equivalent resistance|resistor)\b/i],
    ['Electrostatic Potential and Capacitance', /\b(capacitor|capacitance|dielectric|equipotential|electrostatic potential|potential energy.*charge)\b/i],
    ['Electric Charges and Fields', /\b(gauss.*law|electric flux|coulomb|electric dipole|electric field|point charge)\b/i],
    ['Waves', /\b(doppler|standing wave|stationary wave|organ pipe|beats|string.*frequency|harmonic|progressive wave)\b/i],
    ['Oscillations', /\b(shm|simple harmonic|pendulum|spring.*mass|oscillation|time period|amplitude|restoring force)\b/i],
    ['Kinetic Theory', /\b(rms speed|mean free path|degrees of freedom|equipartition|ideal gas|kinetic theory|boyle|charles)\b/i],
    ['Thermodynamics', /\b(carnot|entropy|isothermal|adiabatic|isobaric|isochoric|first law.*thermodynamics|heat engine|efficiency)\b/i],
    ['Thermal Properties of Matter', /\b(specific heat|latent heat|calorimetry|thermal expansion|thermal conductivity|newton.*cooling|stefan|wien)\b/i],
    ['Mechanical Properties of Fluids', /\b(bernoulli|venturimeter|viscosity|stokes|terminal velocity|surface tension|capillary|archimedes|buoyant|reynolds|pascal)\b/i],
    ['Mechanical Properties of Solids', /\b(young.*modulus|bulk modulus|shear modulus|poisson|stress|strain|hooke.*law|elastic)\b/i],
    ['Gravitation', /\b(kepler|escape velocity|orbital velocity|gravitational|satellite|acceleration due to gravity)\b/i],
    ['System of Particles and Rotational Motion', /\b(moment of inertia|torque|angular momentum|rolling|centre of mass|center of mass|gyration|parallel axis|perpendicular axis)\b/i],
    ['Work, Energy and Power', /\b(work[- ]energy|kinetic energy|potential energy|collision|restitution|power|conservative force)\b/i],
    ['Laws of Motion', /\b(friction|pulley|tension|newton.*law|pseudo force|centripetal|banking|momentum|impulse)\b/i],
    ['Motion in a Plane', /\b(projectile|range|trajectory|relative velocity|vector|cross product|dot product|circular motion)\b/i],
    ['Motion in a Straight Line', /\b(kinematics|acceleration|displacement|velocity[- ]time|free fall|straight line|retardation)\b/i],
    ['Units and Measurements', /\b(dimensional|dimension|significant figure|vernier|screw gauge|percentage error|unit of)\b/i],
  ],
  Chemistry: [
    ['Electrochemistry', /\b(nernst|electrode potential|emf of cell|faraday.*electrolysis|conductance|molar conductivity|kohlrausch|galvanic|electrolytic|salt bridge|cathode|anode)\b/i],
    ['Chemical Kinetics', /\b(rate constant|order of reaction|first order|half[- ]life|arrhenius|activation energy|rate law|molecularity|zero order)\b/i],
    ['Solutions', /\b(molarity|molality|raoult|colligative|osmotic pressure|elevation in boiling|depression in freezing|henry.*law|van'?t hoff|azeotrope|mole fraction)\b/i],
    ['Coordination Compounds', /\b(coordination|ligand|chelate|cft|crystal field|werner|isomerism.*complex|iupac.*complex|ean|spectrochemical)\b/i],
    ['The d- and f-Block Elements', /\b(lanthanoid|lanthanide|actinoid|transition element|kmno4|k2cr2o7|dichromate|permanganate|d-block|f-block)\b/i],
    ['Biomolecules', /\b(glucose|fructose|sucrose|amino acid|peptide|protein|dna|rna|vitamin|carbohydrate|zwitterion|glycosidic|enzyme)\b/i],
    ['Amines', /\b(amine|diazonium|gabriel|hoffmann|carbylamine|hinsberg|aniline|basicity of amine)\b/i],
    ['Aldehydes, Ketones and Carboxylic Acids', /\b(aldehyde|ketone|carboxylic|aldol|cannizzaro|clemmensen|wolff[- ]kishner|tollens|fehling|hell[- ]volhard|esterification)\b/i],
    ['Alcohols, Phenols and Ethers', /\b(alcohol|phenol|ether|lucas|reimer[- ]tiemann|kolbe|williamson|cumene|picric acid)\b/i],
    ['Haloalkanes and Haloarenes', /\b(sn1|sn2|haloalkane|haloarene|alkyl halide|aryl halide|wurtz|finkelstein|swarts|sandmeyer|grignard)\b/i],
    ['Principles Related to Practical Chemistry', /\b(salt analysis|qualitative analysis|lassaigne|titration|chromatography|kjeldahl|carius|flame test|borax bead)\b/i],
    ['Hydrocarbons', /\b(alkane|alkene|alkyne|benzene|markovnikov|ozonolysis|friedel[- ]crafts|aromatic|huckel|peroxide effect)\b/i],
    ['Organic Chemistry: Some Basic Principles and Techniques', /\b(iupac|isomer|tautomer|inductive|resonance|hyperconjugation|carbocation|carbanion|electrophile|nucleophile|chirality|enantiomer)\b/i],
    ['Redox Reactions', /\b(oxidation number|oxidation state|disproportionation|redox|oxidising agent|reducing agent|balancing)\b/i],
    ['Equilibrium', /\b(le chatelier|kp|kc|solubility product|ksp|buffer|ph of|pka|pkb|henderson|ionic equilibrium|acid[- ]base|hydrolysis of salt)\b/i],
    ['Thermodynamics', /\b(enthalpy|entropy|gibbs|hess.*law|bond energy|internal energy|thermodynamic|spontaneous|heat of formation)\b/i],
    ['Chemical Bonding and Molecular Structure', /\b(hybridisation|hybridization|vsepr|molecular orbital|bond order|dipole moment|hydrogen bond|lattice energy|fajan|covalent|ionic bond)\b/i],
    ['Classification of Elements and Periodicity in Properties', /\b(ionisation|ionization|electron gain enthalpy|electronegativity|periodic table|atomic size|isoelectronic)\b/i],
    ['Structure of Atom', /\b(quantum number|orbital|bohr|de broglie|heisenberg|aufbau|pauli|hund|photoelectric|spectral line)\b/i],
    ['Some Basic Concepts of Chemistry', /\b(mole|molar mass|stoichiometry|limiting reagent|empirical formula|avogadro|equivalent weight)\b/i],
  ],
  Mathematics: [
    ['Differential Equations', /\b(differential equation|dy\/dx|order and degree|integrating factor|homogeneous.*equation)\b/i],
    ['Application of Integrals', /\b(area bounded|area under|area enclosed|area between)\b/i],
    ['Integrals', /\b(integral|integration|antiderivative|definite integral|indefinite integral|by parts)\b/i],
    ['Application of Derivatives', /\b(maxima|minima|tangent|normal|increasing|decreasing|rate of change|rolle|lagrange|mean value theorem)\b/i],
    ['Continuity and Differentiability', /\b(continuous|continuity|differentiable|differentiability|chain rule|implicit|logarithmic differentiation)\b/i],
    ['Limits and Derivatives', /\b(lim_|\\lim|limit|l'?hopital|derivative of)\b/i],
    ['Matrices', /\b(matrix|matrices|transpose|symmetric matrix|skew[- ]symmetric|inverse of matrix|adjoint)\b/i],
    ['Determinants', /\b(determinant|cramer|minor|cofactor|singular matrix|area of triangle.*vertices)\b/i],
    ['Vector Algebra', /\b(vector|dot product|scalar product|cross product|unit vector|projection of)\b/i],
    ['Three Dimensional Geometry', /\b(direction cosine|direction ratio|skew line|shortest distance|plane|line in 3d|cartesian equation)\b/i],
    ['Introduction to Three Dimensional Geometry', /\b(octant|distance between.*3d|section formula.*3d)\b/i],
    ['Inverse Trigonometric Functions', /\b(sin\^\{?-1\}?|cos\^\{?-1\}?|tan\^\{?-1\}?|arcsin|arccos|arctan|inverse trig|principal value)\b/i],
    ['Trigonometric Functions', /\b(sin|cos|tan|cot|sec|cosec|trigonometric|general solution)\b/i],
    ['Complex Numbers and Quadratic Equations', /\b(complex number|argand|modulus.*argument|iota|quadratic equation|discriminant|roots of)\b/i],
    ['Permutations and Combinations', /\b(permutation|combination|factorial|ncr|npr|arrange|committee|ways)\b/i],
    ['Binomial Theorem', /\b(binomial|expansion of|middle term|coefficient of x)\b/i],
    ['Sequences and Series', /\b(arithmetic progression|geometric progression|harmonic progression|ap|gp|hp|sum of.*terms|series)\b/i],
    ['Straight Lines', /\b(slope|straight line|intercept|perpendicular distance|angle between lines|collinear)\b/i],
    ['Conic Sections', /\b(circle|parabola|ellipse|hyperbola|eccentricity|focus|directrix|latus rectum|tangent to)\b/i],
    ['Linear Inequalities', /\b(inequality|inequalities|linear programming|feasible region)\b/i],
    ['Statistics', /\b(mean|median|mode|variance|standard deviation|mean deviation)\b/i],
    ['Probability', /\b(probability|bayes|conditional probability|random variable|binomial distribution|dice|coin|cards)\b/i],
    ['Sets, Relations and Functions', /\b(set|subset|relation|reflexive|symmetric|transitive|equivalence|function|domain|range|one-one|onto|bijective)\b/i],
  ],
  Biology: [
    ['Molecular Basis of Inheritance', /\b(dna|rna|transcription|translation|replication|lac operon|codon|genetic code|okazaki|nucleosome|histone)\b/i],
    ['Principles of Inheritance and Variation', /\b(mendel|allele|genotype|phenotype|dihybrid|monohybrid|linkage|crossing over|pedigree|haemophilia|color blindness|trisomy)\b/i],
    ['Biotechnology: Principles and Processes', /\b(restriction enzyme|pcr|plasmid|pbr322|gel electrophoresis|cloning vector|ligase|palindrome)\b/i],
    ['Biotechnology and its Applications', /\b(bt cotton|cry gene|insulin|gene therapy|ada deficiency|transgenic|elisa|rnai|gmo)\b/i],
    ['Human Reproduction', /\b(spermatogenesis|oogenesis|menstrual|placenta|implantation|blastocyst|leydig|sertoli|graafian)\b/i],
    ['Sexual Reproduction in Flowering Plants', /\b(pollen|anther|embryo sac|double fertilization|endosperm|apomixis|polyembryony|tapetum|syngamy)\b/i],
    ['Reproductive Health', /\b(contraceptive|iud|ivf|gift|zift|amniocentesis|vasectomy|tubectomy|mtP)\b/i],
    ['Human Health and Disease', /\b(malaria|typhoid|hiv|aids|antibody|antigen|immunity|vaccine|cancer|oncogene|plasmodium|wuchereria)\b/i],
    ['Microbes in Human Welfare', /\b(penicillin|biogas|methanogen|sewage|bod|cyclosporin|statin|streptokinase|rhizobium)\b/i],
    ['Evolution', /\b(hardy[- ]weinberg|darwin|natural selection|homologous|analogous|adaptive radiation|fossil|australopithecus)\b/i],
    ['Organisms and Populations', /\b(population|carrying capacity|logistic growth|mutualism|commensalism|parasitism|amensalism|niche|biome)\b/i],
    ['Ecosystem', /\b(trophic level|food chain|ecological pyramid|productivity|gpp|npp|decomposition|nutrient cycling)\b/i],
    ['Biodiversity and Conservation', /\b(biodiversity|hotspot|endemic|red data book|iucn|national park|biosphere reserve|species[- ]area)\b/i],
    ['Photosynthesis in Higher Plants', /\b(photosynthesis|chlorophyll|photosystem|calvin cycle|c3|c4|kranz|rubisco|photophosphorylation)\b/i],
    ['Respiration in Plants', /\b(glycolysis|krebs cycle|tca|electron transport|atp synthase|fermentation|respiratory quotient)\b/i],
    ['Plant Growth and Development', /\b(auxin|gibberellin|cytokinin|abscisic|ethylene|photoperiodism|vernalization)\b/i],
    ['Cell Cycle and Cell Division', /\b(mitosis|meiosis|prophase|metaphase|anaphase|telophase|pachytene|chiasmata|interphase|s phase)\b/i],
    ['Cell: The Unit of Life', /\b(mitochondria|ribosome|golgi|endoplasmic reticulum|lysosome|plastid|prokaryotic|eukaryotic|fluid mosaic)\b/i],
    ['Biomolecules', /\b(enzyme|michaelis|km|amino acid|nucleotide|polysaccharide|cofactor|prosthetic)\b/i],
    ['Breathing and Exchange of Gases', /\b(alveoli|spirometer|tidal volume|vital capacity|haemoglobin|bohr effect|oxyhaemoglobin)\b/i],
    ['Body Fluids and Circulation', /\b(ecg|cardiac cycle|sa node|av node|erythrocyte|leukocyte|platelets|blood group|systole|diastole)\b/i],
    ['Excretory Products and their Elimination', /\b(nephron|glomerulus|henle|jga|aldosterone|adh|urea|uricotelic|dialysis)\b/i],
    ['Locomotion and Movement', /\b(sarcomere|actin|myosin|troponin|tropomyosin|synovial|osteoporosis|myasthenia)\b/i],
    ['Neural Control and Coordination', /\b(neuron|synapse|action potential|myelin|cerebellum|hypothalamus|retina|cochlea)\b/i],
    ['Chemical Coordination and Integration', /\b(pituitary|thyroid|adrenal|pancreas|insulin|glucagon|oxytocin|hormone|endocrine)\b/i],
    ['Animal Kingdom', /\b(porifera|cnidaria|platyhelminthes|annelida|arthropoda|mollusca|echinodermata|chordata|mammalia|coelom|notochord)\b/i],
    ['Plant Kingdom', /\b(algae|bryophyte|pteridophyte|gymnosperm|angiosperm|archegonium|alternation of generation)\b/i],
    ['Biological Classification', /\b(monera|protista|fungi|archaebacteria|mycoplasma|virus|viroid|lichen|whittaker)\b/i],
    ['Morphology of Flowering Plants', /\b(placentation|aestivation|phyllotaxy|inflorescence|fabaceae|solanaceae|liliaceae)\b/i],
    ['Anatomy of Flowering Plants', /\b(xylem|phloem|cambium|stomata|vascular bundle|periderm|lenticel)\b/i],
    ['Structural Organisation in Animals', /\b(epithelium|connective tissue|cockroach|frog|adipose|cartilage)\b/i],
    ['The Living World', /\b(taxonomy|binomial nomenclature|herbarium|taxon|taxonomic)\b/i],
  ],
};

const ALIAS_MAP = {
  Physics: {
    electrostatics: 'Electric Charges and Fields',
    capacitance: 'Electrostatic Potential and Capacitance',
    capacitor: 'Electrostatic Potential and Capacitance',
    'rotational motion': 'System of Particles and Rotational Motion',
    kinematics: 'Motion in a Straight Line',
    'modern physics': 'Dual Nature of Radiation and Matter',
    optics: 'Ray Optics and Optical Instruments',
    magnetism: 'Moving Charges and Magnetism',
    semiconductors: 'Semiconductor Electronics',
    'fluid mechanics': 'Mechanical Properties of Fluids',
  },
  Chemistry: {
    'mole concept': 'Some Basic Concepts of Chemistry',
    'atomic structure': 'Structure of Atom',
    periodicity: 'Classification of Elements and Periodicity in Properties',
    'chemical bonding': 'Chemical Bonding and Molecular Structure',
    'ionic equilibrium': 'Equilibrium',
    'chemical equilibrium': 'Equilibrium',
    goc: 'Organic Chemistry: Some Basic Principles and Techniques',
    'general organic chemistry': 'Organic Chemistry: Some Basic Principles and Techniques',
    'd and f block': 'The d- and f-Block Elements',
    'd- and f-block': 'The d- and f-Block Elements',
    'alcohol phenol ether': 'Alcohols, Phenols and Ethers',
    'aldehydes and ketones': 'Aldehydes, Ketones and Carboxylic Acids',
    'carboxylic acids': 'Aldehydes, Ketones and Carboxylic Acids',
    'practical chemistry': 'Principles Related to Practical Chemistry',
  },
  Mathematics: {
    sets: 'Sets, Relations and Functions',
    relations: 'Sets, Relations and Functions',
    functions: 'Sets, Relations and Functions',
    trigonometry: 'Trigonometric Functions',
    'quadratic equations': 'Complex Numbers and Quadratic Equations',
    'complex numbers': 'Complex Numbers and Quadratic Equations',
    'p&c': 'Permutations and Combinations',
    'limits': 'Limits and Derivatives',
    vectors: 'Vector Algebra',
    '3d geometry': 'Three Dimensional Geometry',
    integration: 'Integrals',
    differentiation: 'Continuity and Differentiability',
  },
  Biology: {
    genetics: 'Principles of Inheritance and Variation',
    'cell division': 'Cell Cycle and Cell Division',
    cell: 'Cell: The Unit of Life',
    photosynthesis: 'Photosynthesis in Higher Plants',
    respiration: 'Respiration in Plants',
    biotechnology: 'Biotechnology: Principles and Processes',
    ecology: 'Organisms and Populations',
  },
};

function detectStandardChapter({ subject, chapter = '', questionText = '', conceptTag = '' }) {
  const normSubj = normalizeSubjectName(subject);
  const validChapters = getAllChaptersForSubject(normSubj);
  const rawChap = String(chapter || '').trim();
  const rawLower = rawChap.toLowerCase();

  const isGeneric =
    !rawChap ||
    ['general', 'pyq', 'full syllabus', 'all', 'all chapters', 'mixed', 'misc'].includes(rawLower);

  if (!isGeneric) {
    // 1. Exact case-insensitive match
    const exact = validChapters.find((c) => c.toLowerCase() === rawLower);
    if (exact) return exact;

    // 2. Alias match
    const subjAliases = ALIAS_MAP[normSubj] || {};
    if (subjAliases[rawLower]) return subjAliases[rawLower];

    // 3. Partial substring match against valid chapters
    const partial = validChapters.find(
      (c) => c.toLowerCase().includes(rawLower) || rawLower.includes(c.toLowerCase())
    );
    if (partial) return partial;
  }

  // 4. Keyword match on questionText + conceptTag + rawChap
  const haystack = `${rawChap} ${conceptTag} ${questionText}`.trim();
  const rules = KEYWORD_RULES[normSubj] || [];
  for (const [targetChapter, regex] of rules) {
    if (regex.test(haystack)) {
      return targetChapter;
    }
  }

  // 5. Fallback to the foundational chapter of that subject (never "General")
  return validChapters[0] || 'Units and Measurements';
}

module.exports = {
  NCERT_CHAPTERS,
  normalizeSubjectName,
  getAllChaptersForSubject,
  detectStandardChapter,
};
