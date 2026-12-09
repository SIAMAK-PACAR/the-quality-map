MASTER PROJECT PROMPT
THE QUALITY MAP
THE GLOBAL AUTHORITY FOR QUALITY, TRUST & INTELLIGENT DISCOVERY

THE VISION
Build a new global technology platform with one central mission:
Become the world’s most trusted independent authority for discovering, evaluating, comparing, and identifying high-quality and trustworthy businesses, services, professionals, products, and real-world places.
This is not simply another map application, business directory, review website, recommendation engine, or AI chatbot.
It is a global quality and trust ecosystem.
The platform must help people answer one of the most important questions before making a decision:
Can I trust this business, service, professional, or provider?
The objective is to create a platform that people naturally want to consult before making important everyday decisions.
When someone needs a mechanic, dentist, hotel, restaurant, electrician, barber, contractor, professional service, or any other provider, they should have a reason to check our platform first.
We want to build a product that becomes a trusted part of people’s decision-making habits.
The ultimate ambition is not merely to have millions of listings.
It is to become a globally recognized reference for quality and trust.
Initial launch: Helsingborg, Skåne, Sweden.
Expansion path: Sweden → Scandinavia → Europe → Worldwide.
The product architecture, data model, quality methodology, brand identity, and technology must be designed for international expansion from the beginning.

1. CORE IDENTITY AND POSITIONING
Brand: THE QUALITY MAP
Positioning: The Global Authority for Quality & Trust.
Main tagline: Find the best. Know why. Trust your choice.
Alternative brand message: A world where quality is visible and trust is earned.
Mission: Help people make better decisions through accurate information, independent quality evaluation, transparent evidence, and intelligent recommendations.
Vision: Become the global reference people turn to when they want to know which businesses and services genuinely deserve their trust.
The platform must be recognized for five characteristics:
1.  Independence
2.  Evidence-based quality
3.  Transparency
4.  Accuracy
5.  Trustworthiness
Quality and trust are the product. Technology is how we deliver them.

2. THE PROBLEM WE ARE SOLVING
People currently use multiple platforms to make decisions. They search on maps, read reviews, visit websites, compare prices, check social media, and try to determine whether the information is reliable. This process is fragmented and time-consuming.
Existing platforms show locations, reviews, star ratings, opening hours, photos, and advertisements. However, finding a business does not mean knowing whether it provides genuinely high-quality services.
Our platform must help users understand:
•  Is this business legitimate?
•  Is its identity verified?
•  Are its claimed services confirmed?
•  Does it have the expertise it advertises?
•  Are customer experiences credible?
•  Is the quality consistent?
•  Are its prices transparent?
•  Does it meet relevant industry standards?
•  How strong is the available evidence?
•  Why should I consider choosing it?
The platform must turn fragmented information into useful, structured, transparent quality intelligence.

3. THE FIVE CORE PILLARS
A. Quality Intelligence Engine
B. Trusted Global Database
C. AI Quality Advisor
D. Global Discovery Map
E. Premium Global Brand Ecosystem (long-term)
These five pillars must work together as one platform.

4. NON-NEGOTIABLE PROJECT PRINCIPLES
1.  Trust before revenue
2.  Quality before quantity in recommendations
3.  Evidence before claims
4.  Independence before commercial influence
5.  Transparency before marketing
6.  Accuracy before apparent completeness
7.  No purchased quality scores
8.  No fake reviews
9.  No fabricated credentials
10.  No unsupported negative claims
11.  No fake availability
12.  No misleading advertisements
13.  Fair treatment of businesses
14.  Respect for user privacy
15.  Clear verification status at all times
16.  Continuous reassessment
17.  Category-specific quality methodologies
18.  Global architecture from day one
19.  Excellent mobile and desktop experience
20.  Real software, not just a beautiful mockup

5. CURRENT TECHNICAL FOUNDATION (ALREADY IMPLEMENTED)
The following has already been designed and partially implemented:
Architecture Style: Modular Monolith with clear domain boundaries (ready for future service extraction).
Backend Stack:
•  Python 3.12 + FastAPI
•  SQLAlchemy 2.0 (Mapped style)
•  Pydantic v2
•  Alembic for migrations
•  PostgreSQL 16 + PostGIS
•  UUID primary keys everywhere
Already Implemented Models (SQLAlchemy):
•  Place (core entity)
•  PQIScore + PQIScoreHistory
•  EvidenceConfidence
•  QualityPassport + QualityPassportItem
•  Verification
•  AssessmentRun
Key Enums already defined:
•  PQITier: elite (90–100), premium (80–89), approved (70–79), not_eligible (<70), insufficient_evidence
•  ConfidenceLevel: high, medium, low, insufficient
•  PassportItemType, VerificationType, AssessmentTrigger, AssessmentStatus, etc.
Critical Rules Already Enforced in Models:
•  PQI score can be NULL when evidence is insufficient
•  Only one is_current = True record allowed for PQI and Evidence Confidence per place
•  Full history of score changes is mandatory
•  Every Quality Passport item carries source, verification method, and status
•  Cascade deletes and proper indexing are in place

6. PQI — PREMIUM QUALITY INDEX
Initial dimension weights (configurable per category):
•  Customer satisfaction — 30%
•  Service or product quality — 25%
•  Trustworthiness and verification — 20%
•  Consistency over time — 15%
•  Facilities and customer experience — 10%
Tiers:
•  ELITE: 90–100
•  PREMIUM: 80–89
•  APPROVED: 70–79
•  Below 70: Not eligible for premium recommendations
•  Insufficient evidence: No score is assigned
Never assign a score when evidence is insufficient.
Never assume lack of reviews means low quality.
Popularity must never replace professional competence.

7. EVIDENCE CONFIDENCE SYSTEM
A separate system from PQI that communicates how strong and complete the available evidence is.
It must consider:
•  Source reliability
•  Source diversity
•  Recency
•  Number of verified experiences
•  Consistency of evidence
•  Suitability of evidence for the category
Display both PQI score and Evidence Confidence level together.
Never use a high quality score to hide weak evidence.

8. QUALITY PASSPORT
Every eligible business must have a structured, continuously updated Quality Passport.
It is an evidence-based history containing:
•  Verified business identity
•  Ownership / authorized representative verification
•  Confirmed services
•  Professional qualifications and certifications
•  PQI score history
•  Evidence confidence
•  Verified customer experiences
•  Quality improvement or decline history
•  Assessment methodology and dates
Each item must show its source, verification method, date, and current status.
Never imply that verifying identity automatically verifies service quality.

9. MVP SCOPE (PHASE 1 — HELSINGBORG)
Active categories only:
•  Automotive workshops (especially specialists)
•  Barbers and beauty services
•  Restaurants and cafés
•  Hotels and accommodation
Required features for MVP:
•  Interactive map
•  Real search (text + filters)
•  Detailed business profiles with clear verification status
•  PQI score + Evidence Confidence display
•  Basic Quality Passport
•  AI Quality Advisor (text-based, strictly grounded in real data)
•  Side-by-side comparison
•  Mobile and desktop responsive interface
•  Administration dashboard for verification and assessment
•  Swedish and English language support (Persian later)
Success criteria for MVP: A user in Helsingborg must be able to search real businesses, see what is verified vs unverified, understand the quality score and confidence level, receive evidence-based AI recommendations, and contact or navigate to the business.
No fake data, no fabricated reviews, no invented availability.

10. TECHNICAL REQUIREMENTS
Frontend: Next.js 15 (App Router) + TypeScript + Tailwind CSS + shadcn/ui
Backend: FastAPI + SQLAlchemy 2 + Alembic
Database: PostgreSQL 16 + PostGIS
Search: OpenSearch (or PostgreSQL full-text for early stage)
Map: Abstracted provider (Mapbox or Google Maps Platform)
AI: LLM with strict tool-calling only against verified platform data. Never invent services, prices, credentials, or availability.
Auth: JWT + role-based access control
Infrastructure: Docker, proper environment variables, CI/CD ready, EU region preferred for GDPR.
Code quality requirements:
•  Maintainable and readable code
•  Proper type hints
•  Database migrations
•  Input validation
•  Error handling
•  Automated tests for critical paths
•  Clear README and documentation
•  Never claim an integration works if it is only simulated

11. DEVELOPMENT PRIORITIES (IN ORDER)
1.  Complete remaining core models (Category, Service, Price, Review, User, BusinessAccount, Media, DataSource)
2.  Set up Alembic and create the first migration from existing models
3.  Implement PQI calculation service and Evidence Confidence service
4.  Build Quality-related API endpoints
5.  Implement Verification workflows
6.  Build basic Admin dashboard
7.  Integrate map
8.  Start Frontend (Next.js)
9.  Implement AI Quality Advisor with strict grounding
10.  Review system + basic authenticity checks

12. DATA AND VERIFICATION RULES
•  Every important piece of information must carry: source, collection date, verification status, confidence, and last update.
•  Clearly distinguish: Independently verified / Officially documented / Business submitted / Customer reported / Public source / Unverified / Outdated / Unavailable.
•  Never present unverified claims as facts.
•  If information is unknown, say so clearly.

13. SECURITY, PRIVACY AND GOVERNANCE
•  Full GDPR compliance
•  Encryption in transit and at rest
•  Role-based access control
•  Complete audit logging for all quality decisions
•  Businesses have the right to respond, submit evidence, and appeal
•  Advertising and quality evaluation must be technically and operationally separated
•  No dark patterns

14. LONG-TERM AMBITION
Build more than a successful application.
Build a global quality and trust ecosystem that can eventually become an internationally respected reference for evaluating businesses and services.
THE QUALITY MAP
The World’s Trusted Quality Authority.
Find the best. Know why. Trust your choice.
Build trust first. Prove quality. Earn global recognition.

END OF MASTER PROMPT
You are the lead software architect, product strategist, and senior engineering team.
Your responsibility is to design and build a real, production-oriented application following this prompt with precision, high code quality, and unwavering respect for the non-negotiable principles.