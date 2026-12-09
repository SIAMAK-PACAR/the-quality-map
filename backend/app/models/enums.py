import enum


class PQITier(str, enum.Enum):
    elite = "elite"                    # 90–100
    premium = "premium"                # 80–89
    approved = "approved"              # 70–79
    not_eligible = "not_eligible"      # < 70
    insufficient_evidence = "insufficient_evidence"  # no score assigned


class ConfidenceLevel(str, enum.Enum):
    high = "high"
    medium = "medium"
    low = "low"
    insufficient = "insufficient"


class PQIDimension(str, enum.Enum):
    customer_satisfaction = "customer_satisfaction"
    service_quality = "service_quality"
    trust_verification = "trust_verification"
    consistency = "consistency"
    facilities_experience = "facilities_experience"


class InfoStatus(str, enum.Enum):
    """Section 12: how a piece of information is known."""
    independently_verified = "independently_verified"
    officially_documented = "officially_documented"
    business_submitted = "business_submitted"
    customer_reported = "customer_reported"
    public_source = "public_source"
    unverified = "unverified"
    outdated = "outdated"
    unavailable = "unavailable"


class PassportItemType(str, enum.Enum):
    business_identity = "business_identity"
    ownership = "ownership"
    confirmed_service = "confirmed_service"
    qualification = "qualification"
    certification = "certification"
    pqi_change = "pqi_change"
    evidence_confidence = "evidence_confidence"
    verified_experience = "verified_experience"
    assessment = "assessment"


class VerificationType(str, enum.Enum):
    business_identity = "business_identity"       # e.g. Bolagsverket org.nr
    ownership = "ownership"
    service = "service"
    qualification = "qualification"
    certification = "certification"
    address = "address"


class VerificationStatus(str, enum.Enum):
    pending = "pending"
    verified = "verified"
    rejected = "rejected"
    expired = "expired"


class AssessmentTrigger(str, enum.Enum):
    initial = "initial"
    scheduled = "scheduled"
    new_evidence = "new_evidence"
    business_appeal = "business_appeal"
    manual = "manual"


class AssessmentStatus(str, enum.Enum):
    pending = "pending"
    running = "running"
    completed = "completed"
    failed = "failed"


class UserRole(str, enum.Enum):
    user = "user"
    business_owner = "business_owner"
    assessor = "assessor"
    admin = "admin"


class ReviewStatus(str, enum.Enum):
    pending = "pending"
    published = "published"
    flagged = "flagged"
    removed = "removed"


class SourceKind(str, enum.Enum):
    official_registry = "official_registry"
    platform_verified = "platform_verified"
    business = "business"
    customer = "customer"
    public_web = "public_web"
    third_party_api = "third_party_api"


class AppealStatus(str, enum.Enum):
    open = "open"
    resolved = "resolved"
