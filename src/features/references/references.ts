import type { Reference } from "./types";

// Transcribed from the Normative and Informative References sections of draft-ietf-rpp-core,
// draft-ietf-rpp-data-objects and draft-ietf-rpp-json as rendered from main on 2026-11-28. Titles are the
// documents' own and are not translated. Cited drafts link to their datatracker page, which shows the latest version.
export const REFERENCES_CHECKED = "2026-11-28";

export const RPP_DRAFTS: readonly Reference[] = [
  { id: "draft-ietf-rpp-core", label: "draft-ietf-rpp-core", title: "RESTful Provisioning Protocol (RPP)", url: "https://ietf-wg-rpp.github.io/draft-ietf-rpp-core/draft-ietf-rpp-core.html", citedBy: [{ draft: "json", normative: true }] },
  { id: "draft-ietf-rpp-data-objects", label: "draft-ietf-rpp-data-objects", title: "RESTful Provisioning Protocol (RPP) Data Objects", url: "https://ietf-wg-rpp.github.io/draft-ietf-rpp-data-objects/draft-ietf-rpp-data-objects.html", citedBy: [{ draft: "core", normative: true }, { draft: "json", normative: false }] },
  { id: "draft-ietf-rpp-json", label: "draft-ietf-rpp-json", title: "JSON for RESTful Provisioning Protocol (RPP)", url: "https://ietf-wg-rpp.github.io/draft-ietf-rpp-json/draft-ietf-rpp-json.html", citedBy: [] },
  { id: "draft-ietf-rpp-architecture", label: "draft-ietf-rpp-architecture", title: "RPP Architecture", url: "https://datatracker.ietf.org/doc/draft-ietf-rpp-architecture/", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "draft-ietf-rpp-requirements", label: "draft-ietf-rpp-requirements", title: "RESTful Provisioning Protocol (RPP) - Requirements", url: "https://datatracker.ietf.org/doc/draft-ietf-rpp-requirements/", citedBy: [] },
];

export const RFCS: readonly Reference[] = [
  { id: "rfc791", label: "RFC 791", title: "Internet Protocol", url: "https://www.rfc-editor.org/info/rfc791", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc1035", label: "RFC 1035", title: "Domain names - implementation and specification", url: "https://www.rfc-editor.org/info/rfc1035", citedBy: [{ draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc1738", label: "RFC 1738", title: "Uniform Resource Locators (URL)", url: "https://www.rfc-editor.org/info/rfc1738", citedBy: [{ draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc2026", label: "RFC 2026", title: "The Internet Standards Process -- Revision 3", url: "https://www.rfc-editor.org/info/rfc2026", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc2119", label: "RFC 2119", title: "Key words for use in RFCs to Indicate Requirement Levels", url: "https://www.rfc-editor.org/info/rfc2119", citedBy: [{ draft: "core", normative: true }, { draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc3339", label: "RFC 3339", title: "Date and Time on the Internet: Timestamps", url: "https://www.rfc-editor.org/info/rfc3339", citedBy: [{ draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc3553", label: "RFC 3553", title: "An IETF URN Sub-namespace for Registered Protocol Parameters", url: "https://www.rfc-editor.org/info/rfc3553", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc3596", label: "RFC 3596", title: "DNS Extensions to Support IP Version 6", url: "https://www.rfc-editor.org/info/rfc3596", citedBy: [{ draft: "dataObjects", normative: false }, { draft: "json", normative: false }] },
  { id: "rfc3915", label: "RFC 3915", title: "Domain Registry Grace Period Mapping for the Extensible Provisioning Protocol (EPP)", url: "https://www.rfc-editor.org/info/rfc3915", citedBy: [{ draft: "core", normative: false }, { draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc3986", label: "RFC 3986", title: "Uniform Resource Identifier (URI): Generic Syntax", url: "https://www.rfc-editor.org/info/rfc3986", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc4034", label: "RFC 4034", title: "Resource Records for the DNS Security Extensions", url: "https://www.rfc-editor.org/info/rfc4034", citedBy: [{ draft: "dataObjects", normative: false }, { draft: "json", normative: false }] },
  { id: "rfc4291", label: "RFC 4291", title: "IP Version 6 Addressing Architecture", url: "https://www.rfc-editor.org/info/rfc4291", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc4648", label: "RFC 4648", title: "The Base16, Base32, and Base64 Data Encodings", url: "https://www.rfc-editor.org/info/rfc4648", citedBy: [{ draft: "json", normative: true }] },
  { id: "rfc5234", label: "RFC 5234", title: "Augmented BNF for Syntax Specifications: ABNF", url: "https://www.rfc-editor.org/info/rfc5234", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc5321", label: "RFC 5321", title: "Simple Mail Transfer Protocol", url: "https://www.rfc-editor.org/info/rfc5321", citedBy: [{ draft: "core", normative: false }] },
  { id: "rfc5322", label: "RFC 5322", title: "Internet Message Format", url: "https://www.rfc-editor.org/info/rfc5322", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc5730", label: "RFC 5730", title: "Extensible Provisioning Protocol (EPP)", url: "https://www.rfc-editor.org/info/rfc5730", citedBy: [{ draft: "core", normative: true }, { draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc5731", label: "RFC 5731", title: "Extensible Provisioning Protocol (EPP) Domain Name Mapping", url: "https://www.rfc-editor.org/info/rfc5731", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc5732", label: "RFC 5732", title: "Extensible Provisioning Protocol (EPP) Host Mapping", url: "https://www.rfc-editor.org/info/rfc5732", citedBy: [{ draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc5733", label: "RFC 5733", title: "Extensible Provisioning Protocol (EPP) Contact Mapping", url: "https://www.rfc-editor.org/info/rfc5733", citedBy: [{ draft: "core", normative: true }, { draft: "dataObjects", normative: true }] },
  { id: "rfc5890", label: "RFC 5890", title: "Internationalized Domain Names for Applications (IDNA): Definitions and Document Framework", url: "https://www.rfc-editor.org/info/rfc5890", citedBy: [{ draft: "core", normative: true }, { draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc5891", label: "RFC 5891", title: "Internationalized Domain Names in Applications (IDNA): Protocol", url: "https://www.rfc-editor.org/info/rfc5891", citedBy: [{ draft: "json", normative: true }] },
  { id: "rfc5892", label: "RFC 5892", title: "The Unicode Code Points and Internationalized Domain Names for Applications (IDNA)", url: "https://www.rfc-editor.org/info/rfc5892", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc5893", label: "RFC 5893", title: "Right-to-Left Scripts for Internationalized Domain Names for Applications (IDNA)", url: "https://www.rfc-editor.org/info/rfc5893", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc5910", label: "RFC 5910", title: "Domain Name System (DNS) Security Extensions Mapping for the Extensible Provisioning Protocol (EPP)", url: "https://www.rfc-editor.org/info/rfc5910", citedBy: [{ draft: "dataObjects", normative: false }, { draft: "json", normative: false }] },
  { id: "rfc5952", label: "RFC 5952", title: "A Recommendation for IPv6 Address Text Representation", url: "https://www.rfc-editor.org/info/rfc5952", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc6570", label: "RFC 6570", title: "URI Template", url: "https://www.rfc-editor.org/info/rfc6570", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc6749", label: "RFC 6749", title: "The OAuth 2.0 Authorization Framework", url: "https://www.rfc-editor.org/info/rfc6749", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc6838", label: "RFC 6838", title: "Media Type Specifications and Registration Procedures", url: "https://www.rfc-editor.org/info/rfc6838", citedBy: [{ draft: "json", normative: true }] },
  { id: "rfc6902", label: "RFC 6902", title: "JavaScript Object Notation (JSON) Patch", url: "https://www.rfc-editor.org/info/rfc6902", citedBy: [{ draft: "json", normative: true }] },
  { id: "rfc6903", label: "RFC 6903", title: "Additional Link Relation Types", url: "https://www.rfc-editor.org/info/rfc6903", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc7519", label: "RFC 7519", title: "JSON Web Token (JWT)", url: "https://www.rfc-editor.org/info/rfc7519", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc7617", label: "RFC 7617", title: "The 'Basic' HTTP Authentication Scheme", url: "https://www.rfc-editor.org/info/rfc7617", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc8126", label: "RFC 8126", title: "Guidelines for Writing an IANA Considerations Section in RFCs", url: "https://www.rfc-editor.org/info/rfc8126", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc8174", label: "RFC 8174", title: "Ambiguity of Uppercase vs Lowercase in RFC 2119 Key Words", url: "https://www.rfc-editor.org/info/rfc8174", citedBy: [{ draft: "core", normative: true }, { draft: "dataObjects", normative: true }] },
  { id: "rfc8259", label: "RFC 8259", title: "The JavaScript Object Notation (JSON) Data Interchange Format", url: "https://www.rfc-editor.org/info/rfc8259", citedBy: [{ draft: "core", normative: false }, { draft: "json", normative: true }] },
  { id: "rfc8288", label: "RFC 8288", title: "Web Linking", url: "https://www.rfc-editor.org/info/rfc8288", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc8446", label: "RFC 8446", title: "The Transport Layer Security (TLS) Protocol Version 1.3", url: "https://www.rfc-editor.org/info/rfc8446", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc8543", label: "RFC 8543", title: "Extensible Provisioning Protocol (EPP) Organization Mapping", url: "https://www.rfc-editor.org/info/rfc8543", citedBy: [{ draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc8725", label: "RFC 8725", title: "JSON Web Token Best Current Practices", url: "https://www.rfc-editor.org/info/rfc8725", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc8748", label: "RFC 8748", title: "Registry Fee Extension for the Extensible Provisioning Protocol (EPP)", url: "https://www.rfc-editor.org/info/rfc8748", citedBy: [{ draft: "core", normative: false }] },
  { id: "rfc9068", label: "RFC 9068", title: "JSON Web Token (JWT) Profile for OAuth 2.0 Access Tokens", url: "https://www.rfc-editor.org/info/rfc9068", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc9110", label: "RFC 9110", title: "HTTP Semantics", url: "https://www.rfc-editor.org/info/rfc9110", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc9205", label: "RFC 9205", title: "Building Protocols with HTTP", url: "https://www.rfc-editor.org/info/rfc9205", citedBy: [{ draft: "core", normative: false }] },
  { id: "rfc9325", label: "RFC 9325", title: "Recommendations for Secure Use of Transport Layer Security (TLS) and Datagram Transport Layer Security (DTLS)", url: "https://www.rfc-editor.org/info/rfc9325", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc9457", label: "RFC 9457", title: "Problem Details for HTTP APIs", url: "https://www.rfc-editor.org/info/rfc9457", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc9460", label: "RFC 9460", title: "Service Binding and Parameter Specification via the DNS (SVCB and HTTPS Resource Records)", url: "https://www.rfc-editor.org/info/rfc9460", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc9499", label: "RFC 9499", title: "DNS Terminology", url: "https://www.rfc-editor.org/info/rfc9499", citedBy: [{ draft: "dataObjects", normative: true }] },
  { id: "rfc9535", label: "RFC 9535", title: "JSONPath: Query Expressions for JSON", url: "https://www.rfc-editor.org/info/rfc9535", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc9553", label: "RFC 9553", title: "JSContact: A JSON Representation of Contact Data", url: "https://www.rfc-editor.org/info/rfc9553", citedBy: [{ draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "rfc9651", label: "RFC 9651", title: "Structured Field Values for HTTP", url: "https://www.rfc-editor.org/info/rfc9651", citedBy: [{ draft: "core", normative: true }] },
  { id: "rfc9982", label: "RFC 9982", title: "JSContact Version 2.0: A JSON Representation of Contact Data", url: "https://www.rfc-editor.org/info/rfc9982", citedBy: [{ draft: "json", normative: true }] },
  { id: "rfc10008", label: "RFC 10008", title: "The HTTP QUERY Method", url: "https://www.rfc-editor.org/info/rfc10008", citedBy: [{ draft: "core", normative: false }] },
];

export const INTERNET_DRAFTS: readonly Reference[] = [
  { id: "draft-ietf-jsonschema-json-schema", label: "draft-ietf-jsonschema-json-schema", title: "JSON Schema", url: "https://datatracker.ietf.org/doc/draft-ietf-jsonschema-json-schema/", citedBy: [{ draft: "json", normative: true }] },
  { id: "draft-simmen-rpp-dns-data", label: "draft-simmen-rpp-dns-data", title: "DNS data representation for use in RESTful Provisioning Protocol (RPP)", url: "https://datatracker.ietf.org/doc/draft-simmen-rpp-dns-data/", citedBy: [{ draft: "dataObjects", normative: false }, { draft: "json", normative: false }] },
  { id: "draft-wullink-rpp-jscontact-profile", label: "draft-wullink-rpp-jscontact-profile", title: "JSContact Profile for the RESTful Provisioning Protocol (RPP)", url: "https://datatracker.ietf.org/doc/draft-wullink-rpp-jscontact-profile/", citedBy: [{ draft: "dataObjects", normative: true }] },
];

export const OTHER_STANDARDS: readonly Reference[] = [
  { id: "fielding-2000", label: "Fielding, 2000", publisher: "University of California, Irvine", title: "Architectural Styles and the Design of Network-based Software Architectures", url: "https://www.ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm", citedBy: [{ draft: "core", normative: false }] },
  { id: "iana-idn-tables", label: "IANA IDN tables", publisher: "IANA", title: "Repository of IDN Practices", url: "https://www.iana.org/assignments/idn-tables", citedBy: [{ draft: "core", normative: false }, { draft: "json", normative: true }] },
  { id: "iso-3166-1", label: "ISO 3166-1", publisher: "ISO", title: "Codes for the representation of names of countries and their subdivisions - Part 1: Country code", url: "https://www.iso.org/standard/72482.html", citedBy: [{ draft: "json", normative: true }] },
  { id: "itu-t-e164", label: "ITU-T E.164", publisher: "ITU-T", title: "The international public telecommunication numbering plan", url: "https://www.itu.int/rec/T-REC-E.164", citedBy: [{ draft: "dataObjects", normative: true }, { draft: "json", normative: true }] },
  { id: "semver", label: "SemVer 2.0.0", publisher: "semver.org", title: "Semantic Versioning 2.0.0", url: "https://semver.org/", citedBy: [{ draft: "core", normative: true }] },
  { id: "unicode-uax-15", label: "Unicode UAX #15", publisher: "Unicode Consortium", title: "Unicode Normalization Forms", url: "https://www.unicode.org/reports/tr15/", citedBy: [{ draft: "json", normative: false }] },
  { id: "whatwg-fetch", label: "WHATWG Fetch", publisher: "WHATWG", title: "Fetch - Living Standard", url: "https://fetch.spec.whatwg.org/", citedBy: [{ draft: "core", normative: true }] },
];
