// Donor industry or cause, matched to a bill's Congress.gov policy area,
// legislative subjects, or a specific title. Broad budget, continuing-resolution,
// appropriations, and omnibus vehicles match only when those subjects or the
// title specifically target the industry.

const DONOR_BILL_MATCH = {
  defense: {
    labels: ["defense", "defense contractor", "defense contracting"],
    specificPolicyAreas: [],
    topics: ["foreign"],
    subjectTerms: [
      "defense spending", "military personnel", "military procurement", "military operations",
      "armed forces", "national defense", "defense contracts", "war powers",
    ],
    titleTerms: [
      "national defense authorization", "ndaa", "war powers", "armed forces",
      "department of defense", "defense appropriations", "military construction",
    ],
  },
  crypto: {
    labels: ["crypto", "crypto industry"],
    specificPolicyAreas: [],
    topics: ["economic", "tech"],
    subjectTerms: ["digital assets", "cryptocurrency", "blockchain", "digital commodities", "virtual currency"],
    titleTerms: ["digital asset", "crypto", "blockchain", "digital commodity", "digital commodities"],
  },
  oil_gas: {
    labels: ["oil_gas", "oil & gas", "oil and gas"],
    specificPolicyAreas: ["energy", "environmental protection"],
    topics: ["climate"],
    subjectTerms: [
      "oil and gas", "petroleum", "natural gas", "pipeline", "energy efficiency",
      "air quality", "emissions", "climate change", "environmental protection",
    ],
    titleTerms: ["oil", "natural gas", "petroleum", "pipeline", "emission", "epa", "climate"],
  },
  healthcare: {
    labels: ["healthcare", "health industry"],
    specificPolicyAreas: ["health"],
    topics: ["healthcare"],
    subjectTerms: ["medicare", "medicaid", "prescription drugs", "health insurance", "hospitals", "public health"],
    titleTerms: ["medicare", "medicaid", "prescription drug", "hospital", "health insurance", "public health"],
  },
  finance: {
    labels: ["finance", "banking & finance", "banking and finance"],
    specificPolicyAreas: ["finance and financial sector"],
    topics: ["economic"],
    subjectTerms: [
      "banks and banking", "banking and financial institutions regulation", "banking",
      "securities", "mortgages", "housing finance", "housing finance and home ownership",
      "financial services", "financial services and investments", "consumer credit",
      "digital assets", "cryptocurrency",
    ],
    titleTerms: [
      "bank", "banks", "banking", "credit union", "securities", "mortgage", "mortgages", "housing finance",
      "financial services", "lending", "digital asset", "digital assets", "crypto",
    ],
  },
  labor: {
    labels: ["labor", "labor union"],
    specificPolicyAreas: ["labor and employment"],
    topics: ["economic", "education"],
    subjectTerms: ["labor unions", "collective bargaining", "labor-management relations"],
    titleTerms: ["labor union", "collective bargaining", "minimum wage", "workplace", "worker"],
  },
};

module.exports = { DONOR_BILL_MATCH };
