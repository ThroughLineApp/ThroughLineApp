// Donor industry or cause, matched to a bill's policy area, topic, or title.
// Feed ranking reads this table. A defense contractor does not match a sports bill.

const DONOR_BILL_MATCH = {
  defense: {
    labels: ["defense", "defense contractor", "defense contracting"],
    policyAreas: ["armed forces and national security", "international affairs"],
    tightPolicyAreas: [],
    topics: ["foreign"],
    titleTerms: ["defense", "armed forces", "national security", "ndaa", "armed services", "war powers"],
  },
  crypto: {
    labels: ["crypto", "crypto industry"],
    policyAreas: ["finance and financial sector", "science, technology, communications"],
    tightPolicyAreas: [],
    topics: ["economic", "tech"],
    titleTerms: ["digital asset", "crypto", "blockchain", "digital commodit"],
  },
  oil_gas: {
    labels: ["oil_gas", "oil & gas", "oil and gas"],
    policyAreas: ["energy", "environmental protection", "public lands and natural resources"],
    tightPolicyAreas: ["energy", "environmental protection"],
    topics: ["climate"],
    titleTerms: ["energy", "oil", "gas", "emission", "epa", "environment", "climate", "pipeline"],
  },
  healthcare: {
    labels: ["healthcare", "health industry"],
    policyAreas: ["health"],
    tightPolicyAreas: ["health"],
    topics: ["healthcare"],
    titleTerms: ["health", "medicare", "medicaid", "drug", "pharma", "hospital", "insurer"],
  },
  finance: {
    labels: ["finance", "banking & finance", "banking and finance"],
    policyAreas: ["finance and financial sector", "economics and public finance", "taxation", "commerce", "foreign trade and international finance"],
    tightPolicyAreas: ["finance and financial sector", "taxation"],
    topics: ["economic"],
    titleTerms: ["bank", "financ", "tax", "credit", "securities", "lending", "digital asset"],
  },
  labor: {
    labels: ["labor", "labor union"],
    policyAreas: ["labor and employment", "education"],
    tightPolicyAreas: ["labor and employment"],
    topics: ["economic", "education"],
    titleTerms: ["labor", "wage", "union", "worker", "employment"],
  },
};

module.exports = { DONOR_BILL_MATCH };
