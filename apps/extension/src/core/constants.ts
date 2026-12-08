export const DETECTION_THRESHOLD = 58

export const JOB_URL_RE =
  /(?:career|jobs?|openings?|vacanc(?:y|ies)|positions?|requisition|apply)(?:[/?#=_-]|$)/i

export const JOB_SECTIONS: Record<string, RegExp> = {
  "About the role":
    /^(about (the )?(role|job)|job overview|position overview|the opportunity)$/i,
  Responsibilities:
    /^(key )?responsibilities$|^(what you('ll| will) do|what you('ll| will) bring|what you will be doing)$/i,
  Qualifications:
    /^(minimum|required|basic|preferred)? ?qualifications$|^(what we('re| are) looking for|who you are|your qualifications)$/i,
  Requirements:
    /^(job )?requirements$|^(must have|required skills|experience|what you('ll| will) need)$/i,
  Benefits: /^(benefits|what we offer|perks)$/i
}

export const MAX_JOB_TEXT = 16_000
