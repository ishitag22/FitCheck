import { parseJobDescription } from "~src/services/jobParser"
import type { JobPageData } from "~src/types"

type Props = { job: JobPageData }

export default function JobOverview({ job }: Props) {
  const description = parseJobDescription(job)
  const facts = [
    ["Experience", description.experience],
    ["Education", description.education],
    ["Salary", description.salary]
  ].filter((item): item is [string, string] => Boolean(item[1]))
  const sections = [
    { heading: "Qualifications", items: description.qualifications },
    { heading: "Required skills", items: description.requiredSkills },
    { heading: "Preferred skills", items: description.preferredSkills },
    { heading: "Responsibilities", items: description.responsibilities },
    { heading: "Benefits", items: description.benefits },
    { heading: "Other requirements", items: description.otherRequirements }
  ].filter((section) => section.items.length > 0)

  return (
    <section className="section-block job-overview" aria-labelledby="job-overview-title">
      <div className="section-title">
        <h2 id="job-overview-title">Role details</h2>
        <span className="count-pill">{facts.length + sections.length}</span>
      </div>

      {facts.length > 0 && (
        <dl className="job-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {sections.length > 0 ? (
        <div className="findings-list">
          {sections.map((section, index) => (
            <details className="finding" key={section.heading} open={index === 0}>
              <summary>
                <span className="finding-marker">{String(index + 1).padStart(2, "0")}</span>
                <span>{section.heading}</span>
                <span className="chevron" aria-hidden="true">⌄</span>
              </summary>
              <ul className="job-overview-list">
                {section.items.map((item, itemIndex) => (
                  <li key={`${itemIndex}-${item}`}>{item}</li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      ) : facts.length === 0 ? (
        <div className="notice">
          <strong>No structured job details found</strong>
          <span>Open “What FitCheck found” or the extracted page text to review the posting.</span>
        </div>
      ) : null}
      <p className="job-overview-note">
        These details are extracted from visible page text and may be incomplete. Check the original posting.
      </p>
    </section>
  )
}
