export const DETECTION_THRESHOLD = 58

// Common paths used for recruiting, hiring, employment, and career pages.
export const JOB_URL_RE =
  /(?:career(?:s)?|jobs?|employment|opportunit(?:y|ies)|openings?|vacanc(?:y|ies)|positions?|roles?|requisition(?:s)?|recruit(?:ing|ment)|hiring|talent|internships?|apprenticeships?|graduates?|students?|campus|placements?|join[-_]?us|join[-_]?our[-_]?team|join[-_]?the[-_]?team|work[-_]?with[-_]?us|apply)(?:[/?#=_-]|$)/i

export const CAREER_LANGUAGE_RE =
  /\b(?:careers?|jobs?|employment|opportunit(?:y|ies)|openings?|vacanc(?:y|ies)|positions?|roles?|recruit(?:ing|ment)|hiring|now hiring|talent acquisition|early talent|internships?|apprenticeships?|graduate (?:programs?|roles?|jobs?)|student (?:jobs?|opportunit(?:y|ies))|campus (?:recruitment|hiring|jobs?)|work with us|join (?:us|our|the) team)\b/i

export const CAREER_CTA_RE =
  /\b(?:(?:view|browse|search|explore|find|see|discover)\s+(?:all\s+)?(?:jobs?|roles?|positions?|opportunit(?:y|ies)|openings?|careers?)|current (?:openings?|opportunit(?:y|ies))|join (?:our|the) team|work with us|we(?:'re| are) hiring)\b/i

export const JOB_SECTIONS: Record<string, RegExp> = {
  "About the role":
    /^(about (the )?(role|job|position|opportunity)|job overview|role overview|position overview|job details)$/i,
  Responsibilities:
    /^(key )?responsibilities$|^(what you('ll| will) do|what you('ll| will) bring|what you will be doing|day.to.day|duties)$/i,
  Qualifications:
    /^(minimum|required|basic|preferred)? ?qualifications$|^(what we('re| are) looking for|who you are|your qualifications|candidate profile)$/i,
  Requirements:
    /^(job )?requirements$|^(must have|required skills|experience|what you('ll| will) need|what you('ll| will) bring|skills and experience)$/i,
  Benefits: /^(benefits|what we offer|perks)$/i
}

export const MAX_JOB_TEXT = 16_000
