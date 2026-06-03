# services/ai_service.py

from datetime import datetime
from typing import Any


HIGH_VALUE_KEYWORDS = [
    "manpower",
    "outsourcing",
    "facility management",
    "housekeeping",
    "cleaning",
    "sanitation",
    "skill",
    "training",
    "vocational",
    "capacity building",
    "it services",
    "software",
    "portal",
    "application development",
    "web development",
    "consultancy",
    "consultant",
    "pmu",
    "healthcare",
    "staff nurse",
    "security",
    "helpdesk",
    "call centre",
    "call center",
    "operation and maintenance",
    "o&m",
]

CATEGORY_RULES = {
    "Manpower Outsourcing": [
        "manpower",
        "outsourcing",
        "staffing",
        "deployment",
        "human resource",
        "hr services",
    ],
    "Facility Management": [
        "facility management",
        "housekeeping",
        "cleaning",
        "sanitation",
        "mechanized cleaning",
        "maintenance",
    ],
    "Skill Development": [
        "skill",
        "training",
        "vocational",
        "capacity building",
        "livelihood",
        "placement",
    ],
    "IT / Software": [
        "software",
        "web portal",
        "mobile application",
        "it services",
        "system integrator",
        "application development",
        "portal development",
    ],
    "Consultancy": [
        "consultancy",
        "consultant",
        "professional services",
        "pmu",
        "project management",
    ],
    "Healthcare Staffing": [
        "healthcare",
        "hospital",
        "nurse",
        "staff nurse",
        "medical",
        "health",
    ],
    "Security Services": [
        "security",
        "surveillance",
        "guard",
    ],
    "Civil / Construction": [
        "road",
        "bridge",
        "civil",
        "construction",
        "repair",
        "building",
        "drain",
        "culvert",
    ],
    "Electrical": [
        "electrical",
        "substation",
        "transformer",
        "cable",
        "lt panel",
        "ht panel",
    ],
}


def analyze_tender(
    title: str,
    department: str | None = None,
    description: str | None = None,
    deadline_dt: datetime | None = None,
    budget_max: int | None = None,
) -> dict[str, Any]:
    """
    Lightweight AI-style tender analysis.

    This is deterministic and local for now.
    Later we can replace/augment this with Claude/OpenAI calls.
    """

    combined_text = " ".join(
        [
            title or "",
            department or "",
            description or "",
        ]
    ).lower()

    category = classify_category(combined_text)
    keywords = extract_keywords(combined_text)
    match_score = calculate_match_score(combined_text, deadline_dt, budget_max)
    risk_level = calculate_risk_level(combined_text, deadline_dt)
    summary = generate_summary(title, department, category, match_score, risk_level)
    who_should_apply = generate_who_should_apply(category)

    return {
        "ai_summary": summary,
        "ai_category": category,
        "ai_keywords": keywords,
        "ai_risk_level": risk_level,
        "ai_who_should_apply": who_should_apply,
        "ai_match_score": match_score,
    }


def classify_category(text: str) -> str:
    best_category = "Other"
    best_score = 0

    for category, keywords in CATEGORY_RULES.items():
        score = sum(1 for keyword in keywords if keyword in text)

        if score > best_score:
            best_category = category
            best_score = score

    return best_category


def extract_keywords(text: str) -> list[str]:
    found_keywords = []

    for keyword in HIGH_VALUE_KEYWORDS:
        if keyword in text:
            found_keywords.append(keyword)

    return found_keywords[:12]


def calculate_match_score(
    text: str,
    deadline_dt: datetime | None,
    budget_max: int | None,
) -> int:
    score = 35

    keyword_hits = sum(1 for keyword in HIGH_VALUE_KEYWORDS if keyword in text)
    score += min(keyword_hits * 8, 40)

    if budget_max:
        if budget_max >= 1_000_000:
            score += 8
        if budget_max >= 5_000_000:
            score += 7

    if deadline_dt:
        days_left = (deadline_dt - datetime.utcnow()).days

        if days_left < 0:
            score -= 30
        elif days_left <= 3:
            score -= 12
        elif days_left <= 10:
            score += 2
        elif days_left <= 30:
            score += 8

    return max(0, min(100, score))


def calculate_risk_level(text: str, deadline_dt: datetime | None) -> str:
    risk_score = 0

    risky_terms = [
        "urgent",
        "short notice",
        "limited tender",
        "high value",
        "complex",
        "turnkey",
        "epc",
    ]

    for term in risky_terms:
        if term in text:
            risk_score += 1

    if deadline_dt:
        days_left = (deadline_dt - datetime.utcnow()).days

        if days_left < 0:
            return "high"

        if days_left <= 5:
            risk_score += 2
        elif days_left <= 10:
            risk_score += 1

    if risk_score >= 3:
        return "high"

    if risk_score >= 1:
        return "medium"

    return "low"


def generate_summary(
    title: str,
    department: str | None,
    category: str,
    match_score: int,
    risk_level: str,
) -> str:
    department_text = department or "the listed government department"

    return (
        f"This tender from {department_text} appears to fall under {category}. "
        f"The current AI match score is {match_score}/100 with a {risk_level} risk level, "
        f"based on title, department, keywords, deadline sensitivity, and business relevance."
    )


def generate_who_should_apply(category: str) -> str:
    if category == "Manpower Outsourcing":
        return "Agencies experienced in manpower deployment, staffing, HR services, and government outsourcing contracts should review this tender."

    if category == "Facility Management":
        return "Facility management, housekeeping, cleaning, sanitation, and operations vendors should review this opportunity."

    if category == "Skill Development":
        return "Training partners, skilling organizations, vocational education providers, and placement-linked training agencies should review this tender."

    if category == "IT / Software":
        return "Software companies, system integrators, portal development teams, and IT service providers should review this tender."

    if category == "Consultancy":
        return "Consulting firms, PMU teams, project management agencies, and professional service providers should evaluate this tender."

    if category == "Healthcare Staffing":
        return "Healthcare staffing agencies, hospital manpower providers, and medical support service vendors should review this opportunity."

    return "Relevant vendors should review the tender requirements, eligibility conditions, deadline, and commercial terms before applying."