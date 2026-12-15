import {Issue} from "../issue";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IObject} from "../objects/_iobject";
import {IFile} from "../files/_ifile";
import * as Objects from "../objects";
import {ABAPObject} from "../objects/_abap_object";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {XMLParser, XMLValidator} from "fast-xml-parser";
import {Severity} from "../severity";
import {unescape, xmlToArray} from "../xml_utils";
import * as Statements from "../abap/2_statements/statements";
import {Comment} from "../abap/2_statements/statements/_statement";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";

const ABAPGIT_ATTRIBUTES: [string, RegExp][] = [
  ["version", /<abapGit\b[^>]*\bversion="([^"]+)"/],
  ["serializer_version", /<abapGit\b[^>]*\bserializer_version="([^"]+)"/],
];

export class XMLConsistencyConf extends BasicRuleConfig {
  /** Problem severity for text and translation length checks */
  public textAndTranslationLengthSeverity?: Severity = Severity.Error;
  /** Problem severity for data element(DTEL) field checks */
  public dataElementSeverity?: Severity = Severity.Error;
  /** Problem severity for transparent table checks */
  public transparentTableSeverity?: Severity = Severity.Error;
}

export class XMLConsistency implements IRule {

  private conf = new XMLConsistencyConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "xml_consistency",
      title: "XML consistency",
      shortDescription: `Checks the consistency of main XML files`,
      extendedInformation: `Checks:
* XML is well-formed and parseable
* Naming for CLAS and INTF objects
* CLAS and INTF objects do not contain fields that abapGit clears, eg. AUTHOR, CREATEDON and VERSION
* QUAN fields in TABL objects have reference table and field values
* Transparent TABL objects have delivery class and size category set
* TABL fields with a built-in type carry the INTTYPE abapGit serializes for it, for the confirmed pairs
* CLAS and INTF descriptions(DESCRIPTIONS, DESCRIPTIONS_SUB, DESCRIPTIONS_CLASS) do not contain duplicate keys, abapGit fails inserting them
* Documentation lines(TDLINE) in CLAS and INTF objects are max 72 characters, longer lines are cut by the system
* Lock parameter names in ENQU objects are max 16 characters
* DEVC objects are serialized as package.devc.xml
* The ABAP Doc shorttext synchronized in front of a global CLASS ... DEFINITION or INTERFACE equals the description(DESCRIPT)
  of the XML, activation writes the shorttext into the description, so a difference shows as a changed XML after every pull
* Texts and translations do not exceed maximum allowed length.`,
      tags: [RuleTag.Naming, RuleTag.Syntax],
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: XMLConsistencyConf) {
    this.conf = conf;
  }

  public initialize(_reg: IRegistry) {
    return this;
  }

  public run(obj: IObject): Issue[] {
    const issues: Issue[] = [];

    const file = obj.getXMLFile();
    if (file === undefined) {
      return issues;
    }

    const xml = obj.getXML();
    if (xml) {
      const res = XMLValidator.validate(xml);
      if (res !== true) {
        issues.push(Issue.atRow(file, 1, "XML parser error: " + res.err.msg, this.getMetadata().key, this.conf.severity));
      } else {
        for (const [attribute, regex] of ABAPGIT_ATTRIBUTES) {
          const value = xml.match(regex)?.[1];
          if (value !== undefined && value.match(/^v\d\.\d\.\d$/) === null) {
            issues.push(Issue.atRow(file, 1, `Unexpected abapGit ${attribute} "${value}"`, this.getMetadata().key, this.conf.severity));
          }
        }
      }
    }

    // todo, have some XML validation in each object?
    if (obj instanceof Objects.Class) {
      issues.push(...this.runClass(obj, file));
    } else if (obj instanceof Objects.Interface) {
      issues.push(...this.runInterface(obj, file));
    } else if (obj instanceof Objects.DataElement) {
      issues.push(...this.runDataElement(obj, file));
    } else if (obj instanceof Objects.Domain) {
      issues.push(...this.runDomain(obj, file));
    } else if (obj instanceof Objects.Transaction) {
      issues.push(...this.runTransaction(obj, file));
    } else if (obj instanceof Objects.MessageClass) {
      issues.push(...this.runMessageClass(obj, file));
    } else if (obj instanceof Objects.Table) {
      issues.push(...this.runTable(obj, file));
    } else if (obj instanceof Objects.LockObject) {
      issues.push(...this.runLockObject(obj, file));
    } else if (obj instanceof Objects.Package) {
      issues.push(...this.runPackage(obj, file));
    }

    if (obj instanceof ABAPObject) {
      issues.push(...this.runTextPool(obj, file));
    }

    return issues;
  }

  private runClass(obj: Objects.Class, file: IFile): Issue[] {
    const issues: Issue[] = [];
    const name = obj.getNameFromXML();
    if (name === undefined) {
      issues.push(Issue.atRow(file, 1, "Name undefined in XML", this.getMetadata().key, this.conf.severity));
    } else if (obj.getDescription() && obj.getDescription()!.length > 60) {
      issues.push(Issue.atRow(file, 1, "Description too long", this.getMetadata().key, this.conf.severity));
    } else if (name !== obj.getName().toUpperCase()) {
      issues.push(Issue.atRow(file, 1, "Name in XML does not match object", this.getMetadata().key, this.conf.severity));
    } else if (obj.getMainABAPFile()?.getStructure() !== undefined && obj.getClassDefinition() === undefined) {
      issues.push(Issue.atRow(file, 1, "Class matching XML name not found in ABAP file", this.getMetadata().key, this.conf.severity));
    }
    issues.push(...this.checkClearedFields(obj, file, "VSEOCLASS", XMLConsistency.clearedClassFields));
    issues.push(...this.checkShorttextDescription(obj, "VSEOCLASS", Statements.ClassDefinition));
    issues.push(...this.checkDuplicateDescriptions(obj, file));
    issues.push(...this.checkDocumentationLines(obj, file));
    return issues;
  }

  // abapGit deletes the description rows and inserts the XML list with INSERT ... FROM TABLE,
  // a duplicate primary key raises DBSQL_DUPLICATE_KEY_ERROR, see ZCL_ABAPGIT_OO_BASE
  private static readonly descriptionTables: {list: string, row: string, keys: string[]}[] = [
    {list: "DESCRIPTIONS", row: "SEOCOMPOTX", keys: ["CMPNAME", "LANGU"]},
    {list: "DESCRIPTIONS_SUB", row: "SEOSUBCOTX", keys: ["CMPNAME", "SCONAME", "LANGU"]},
    {list: "DESCRIPTIONS_CLASS", row: "SEOCLASSTX", keys: ["LANGU"]},
  ];

  // the ISO language of an ABAP Doc lang attribute and the one character SAP language of the XML
  private static readonly languages: {[iso: string]: string} = {
    "en": "E", "de": "D", "fr": "F", "es": "S", "it": "I", "ja": "J", "nl": "N", "pt": "P", "ru": "R", "zh": "1",
  };

  /** the shorttext synchronized in front of the global class or interface differs from DESCRIPT of the XML */
  private checkShorttextDescription(obj: ABAPObject, header: string,
                                    statementType: typeof Statements.ClassDefinition | typeof Statements.Interface): Issue[] {
    const abapFile = obj.getMainABAPFile();
    const xml = obj.getXML();
    if (abapFile === undefined || xml === undefined) {
      return [];
    }
    let vseo: any;
    try {
      const parsed = new XMLParser({parseTagValue: false, ignoreAttributes: true, trimValues: false}).parse(xml);
      vseo = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.[header];
    } catch {
      return [];
    }
    const description = typeof vseo?.DESCRIPT === "string" ? vseo.DESCRIPT.trim() : "";
    const language = typeof vseo?.LANGU === "string" ? vseo.LANGU.trim().toUpperCase() : "";
    if (description === "") {
      return [];
    }

    const statements = abapFile.getStatements();
    const index = statements.findIndex(s => s.get() instanceof statementType
      && /\sPUBLIC\b/i.test(s.concatTokens()));
    if (index < 0) {
      return [];
    }
    const block: AbstractToken[] = [];
    let row = statements[index].getStart().getRow();
    for (let i = index - 1; i >= 0; i--) {
      const token = statements[i].getFirstToken();
      if (!(statements[i].get() instanceof Comment) || token.getStr().startsWith(`"!`) === false
          || token.getStart().getRow() !== row - 1) {
        break;
      }
      block.unshift(token);
      row = token.getStart().getRow();
    }
    if (block.length === 0) {
      return [];
    }

    const text = block.map(t => t.getStr().substring(2)).join("\n");
    const match = /<p\s([^>]*)>([\s\S]*?)<\/p>/gi;
    let found: RegExpExecArray | null;
    while ((found = match.exec(text)) !== null) {
      const attributes = found[1];
      if (/class\s*=\s*"shorttext\s+synchronized"/i.test(attributes) === false) {
        continue;
      }
      const lang = attributes.match(/lang\s*=\s*"([^"]*)"/i)?.[1].toLowerCase();
      if (lang !== undefined && language !== "" && XMLConsistency.languages[lang] !== language) {
        continue;
      }
      const shorttext = this.decodeHtml(found[2].replace(/\s+/g, " ").trim());
      if (shorttext !== description) {
        const token = block[text.substring(0, found.index).split("\n").length - 1];
        const message = `Shorttext synchronized "${shorttext}" differs from the description in the XML "${description}", ` +
          `activation writes the shorttext into the description`;
        return [Issue.atToken(abapFile, token, message, this.getMetadata().key, this.conf.severity)];
      }
    }
    return [];
  }

  private decodeHtml(text: string): string {
    return text.replace(/&#(\d+);/g, (_m, d) => String.fromCharCode(parseInt(d, 10)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'")
      .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
  }

  private checkDuplicateDescriptions(obj: IObject, file: IFile): Issue[] {
    const issues: Issue[] = [];
    const xml = obj.getXML();
    if (xml === undefined || xml.indexOf("<DESCRIPTIONS") < 0) {
      return issues;
    }
    let values: any;
    try {
      const parsed = new XMLParser({parseTagValue: false, ignoreAttributes: true, trimValues: false}).parse(xml);
      values = parsed?.abapGit?.["asx:abap"]?.["asx:values"];
    } catch {
      return issues;
    }
    if (values === undefined) {
      return issues;
    }

    for (const table of XMLConsistency.descriptionTables) {
      const seen = new Set<string>();
      const reported = new Set<string>();
      for (const row of xmlToArray(values[table.list]?.[table.row])) {
        const keyValues = table.keys.map(k => (typeof row?.[k] === "string" ? row[k] : "").trim());
        const key = keyValues.join("|");
        if (!seen.has(key)) {
          seen.add(key);
          continue;
        } else if (reported.has(key)) {
          continue;
        }
        reported.add(key);
        const language = `language ${keyValues.pop()}`;
        const subject = keyValues.length > 0 ? `${keyValues.join(" / ")} (${language})` : language;
        const message = `Duplicate description in ${table.list} for ${subject}`;
        issues.push(Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

  // the documentation editor stores lines of max 72 characters, longer TDLINEs are cut when deserialized
  private checkDocumentationLines(obj: IObject, file: IFile): Issue[] {
    const maxLength = 72;
    const issues: Issue[] = [];
    const xml = obj.getXML();
    if (xml === undefined) {
      return issues;
    }
    const regex = /<TDLINE>([^<]*)<\/TDLINE>/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(xml)) !== null) {
      const text = unescape(match[1]);
      if (text.length > maxLength) {
        const row = xml.substring(0, match.index).split("\n").length;
        const message = `Documentation line exceeds maximum length of ${maxLength} characters (actual: ${text.length}), "${text}"`;
        issues.push(Issue.atRow(file, row, message, this.getMetadata().key, this.conf.textAndTranslationLengthSeverity));
      }
    }
    return issues;
  }

  // fields abapGit clears before serializing, see ZCL_ABAPGIT_OO_CLASS and ZCL_ABAPGIT_OO_INTERFACE;
  // abapGit omits initial fields, so any occurrence shows as a diff on every pull
  private static readonly clearedInterfaceFields = [
    "UUID", "AUTHOR", "CREATEDON", "CHANGEDBY", "CHANGEDON", "CHGDANYBY", "CHGDANYON", "R3RELEASE", "VERSION",
  ];
  private static readonly clearedClassFields = [
    ...XMLConsistency.clearedInterfaceFields, "CLSFINAL", "CLSABSTRCT", "EXPOSURE",
  ];

  private checkClearedFields(obj: IObject, file: IFile, structure: string, fields: string[]): Issue[] {
    const issues: Issue[] = [];
    const xml = obj.getXML();
    const start = xml?.indexOf(`<${structure}>`) ?? -1;
    if (xml === undefined || start < 0) {
      return issues;
    }
    const end = xml.indexOf(`</${structure}>`, start);
    if (end < 0) {
      return issues;
    }

    const present = new Set<string>();
    const tag = /<([A-Z0-9_]+)[\s/>]/g;
    tag.lastIndex = start + structure.length + 2;
    let match: RegExpExecArray | null;
    while ((match = tag.exec(xml)) !== null && match.index < end) {
      present.add(match[1]);
    }

    for (const field of fields) {
      if (present.has(field)) {
        const message = `Field ${field} in ${structure} is cleared by abapGit and should not be in the XML`;
        issues.push(Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

  private runTextPool(obj: ABAPObject, file: IFile): Issue[] {
    const issues: Issue[] = [];
    const push = (issue: Issue | undefined) => { if (issue) { issues.push(issue); } };
    for (const [key, el] of Object.entries(obj.getTextElements())) {
      push(this.checkTextLength(file, `ENTRY[${key}]`, el.entry, el.maxLength));
    }
    for (const translation of obj.getTextElementsTranslations()) {
      for (const [key, el] of Object.entries(translation.textElements)) {
        push(this.checkTextLength(file, `ENTRY[${key}]`, el.entry, el.maxLength, translation.language));
      }
    }
    return issues;
  }

  private runInterface(obj: Objects.Interface, file: IFile): Issue[] {
    const issues: Issue[] = [];
    const name = obj.getNameFromXML();
    if (name === undefined) {
      issues.push(Issue.atRow(file, 1, "Name undefined in XML", this.getMetadata().key, this.conf.severity));
    } else if (obj.getDescription() && obj.getDescription()!.length > 60) {
      issues.push(Issue.atRow(file, 1, "Description too long", this.getMetadata().key, this.conf.severity));
    } else if (name !== obj.getName().toUpperCase()) {
      issues.push(Issue.atRow(file, 1, "Name in XML does not match object", this.getMetadata().key, this.conf.severity));
    } else if (obj.getDefinition() !== undefined && obj.getDefinition()?.getName().toUpperCase() !== name.toUpperCase()) {
      issues.push(Issue.atRow(file, 1, "Interface matching XML name not found in ABAP file", this.getMetadata().key, this.conf.severity));
    }
    issues.push(...this.checkClearedFields(obj, file, "VSEOINTERF", XMLConsistency.clearedInterfaceFields));
    issues.push(...this.checkShorttextDescription(obj, "VSEOINTERF", Statements.Interface));
    issues.push(...this.checkDuplicateDescriptions(obj, file));
    issues.push(...this.checkDocumentationLines(obj, file));
    return issues;
  }

  private checkTextLength(file: IFile, fieldName: string, text: string | undefined,
                          maxLength: string | number | undefined, lang?: string): Issue | undefined {
    if (text === undefined || maxLength === undefined) {
      return undefined;
    }
    const max = typeof maxLength === "number" ? maxLength : parseInt(maxLength, 10);
    if (text.length > max) {
      const prefix = lang ? `[${lang}] ` : "";
      return Issue.atRow(file, 1,
                         `${prefix}${fieldName} "${text}" exceeds maximum length of ${max} characters (actual: ${text.length})`,
                         this.getMetadata().key, this.conf.textAndTranslationLengthSeverity);
    }
    return undefined;
  }

  private runDataElement(obj: Objects.DataElement, file: IFile): Issue[] {
    const issues: Issue[] = [];
    const texts = obj.getTexts();
    const maxLengths = obj.getTextMaxLengths();
    const hasLabelTexts = texts?.short !== undefined
      || texts?.medium !== undefined
      || texts?.long !== undefined
      || texts?.heading !== undefined;

    if (texts?.short !== undefined) {
      const issue = this.checkRequiredField(file, "SCRLEN1", maxLengths?.short);
      if (issue) {issues.push(issue);}
    }
    if (texts?.medium !== undefined) {
      const issue = this.checkRequiredField(file, "SCRLEN2", maxLengths?.medium);
      if (issue) {issues.push(issue);}
    }
    if (texts?.long !== undefined) {
      const issue = this.checkRequiredField(file, "SCRLEN3", maxLengths?.long);
      if (issue) {issues.push(issue);}
    }
    if (texts?.heading !== undefined) {
      const issue = this.checkRequiredField(file, "HEADLEN", maxLengths?.heading);
      if (issue) {issues.push(issue);}
    }
    if (hasLabelTexts) {
      const issue = this.checkRequiredField(file, "DTELMASTER", obj.getDtelMaster());
      if (issue) {issues.push(issue);}
    }

    for (const issue of [
      this.checkTextLength(file, "DDTEXT", obj.getDescription(), 60),
      this.checkTextLength(file, "SCRTEXT_S", texts?.short, maxLengths?.short),
      this.checkTextLength(file, "SCRTEXT_M", texts?.medium, maxLengths?.medium),
      this.checkTextLength(file, "SCRTEXT_L", texts?.long, maxLengths?.long),
      this.checkTextLength(file, "REPTEXT", texts?.heading, maxLengths?.heading),
    ]) {
      if (issue) {issues.push(issue);}
    }

    for (const translation of obj.getTextsTranslations() ?? []) {
      const lang = translation.language;
      for (const issue of [
        this.checkTextLength(file, "DDTEXT", translation.description, 60, lang),
        this.checkTextLength(file, "SCRTEXT_S", translation.short, maxLengths?.short, lang),
        this.checkTextLength(file, "SCRTEXT_M", translation.medium, maxLengths?.medium, lang),
        this.checkTextLength(file, "SCRTEXT_L", translation.long, maxLengths?.long, lang),
        this.checkTextLength(file, "REPTEXT", translation.heading, maxLengths?.heading, lang),
      ]) {
        if (issue) {issues.push(issue);}
      }
    }

    return issues;
  }

  private checkRequiredField(file: IFile, fieldName: string, value: string | undefined): Issue | undefined {
    if (value === undefined || value === "") {
      return Issue.atRow(file, 1, `Missing required field ${fieldName} in DD04V`,
                         this.getMetadata().key, this.conf.dataElementSeverity);
    }
    return undefined;
  }

  private runDomain(obj: Objects.Domain, file: IFile): Issue[] {
    const maxTextLength = 60;
    const issues: Issue[] = [];

    const push = (issue: Issue | undefined) => { if (issue) { issues.push(issue); } };

    push(this.checkTextLength(file, "DDTEXT", obj.getDescription(), maxTextLength));

    for (const fixedValue of obj.getFixedValues() ?? []) {
      push(this.checkTextLength(file, "DDTEXT", fixedValue.description, maxTextLength, fixedValue.language));
    }
    for (const translationFixedValue of obj.getFixedValuesTranslations() ?? []) {
      push(this.checkTextLength(file, "DDTEXT", translationFixedValue.description, maxTextLength, translationFixedValue.language));
    }

    return issues;
  }

  private runTransaction(obj: Objects.Transaction, file: IFile): Issue[] {
    const maxTextLength = 36;
    const issues: Issue[] = [];

    const push = (issue: Issue | undefined) => { if (issue) { issues.push(issue); } };

    push(this.checkTextLength(file, "TTEXT", obj.getDescription(), maxTextLength));

    for (const translation of obj.getTextsTranslations() ?? []) {
      push(this.checkTextLength(file, "TTEXT", translation.description, maxTextLength, translation.language));
    }

    return issues;
  }

  private runMessageClass(obj: Objects.MessageClass, file: IFile): Issue[] {
    const maxTextLength = 73;
    const issues: Issue[] = [];

    const push = (issue: Issue | undefined) => { if (issue) { issues.push(issue); } };

    for (const msg of obj.getMessages()) {
      push(this.checkTextLength(file, `TEXT[${msg.getNumber()}]`, msg.getMessage(), maxTextLength));
    }

    for (const translation of obj.getTextsTranslations() ?? []) {
      push(this.checkTextLength(file, `TEXT[${translation.number}]`, translation.text, maxTextLength, translation.language));
    }

    return issues;
  }

  private runPackage(obj: Objects.Package, file: IFile): Issue[] {
    // abapGit always serializes DEVC as package.devc.xml, the package name comes from the folder;
    // the object name is taken from the filename, so it must be PACKAGE
    if (obj.getName().toUpperCase() !== "PACKAGE") {
      const message = `DEVC file must be named "package.devc.xml", found "${obj.getName().toLowerCase()}.devc.xml"`;
      return [Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.severity)];
    }
    return [];
  }

  private runLockObject(obj: Objects.LockObject, file: IFile): Issue[] {
    const maxParameterLength = 16;
    const issues: Issue[] = [];
    for (const parameter of obj.getParameters() ?? []) {
      if (parameter.VIEWFIELD.length > maxParameterLength) {
        const message = `Lock parameter ${parameter.VIEWFIELD} exceeds maximum length of ` +
          `${maxParameterLength} characters (actual: ${parameter.VIEWFIELD.length})`;
        issues.push(Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

  // INTTYPE that abapGit serializes for a built-in DATATYPE, confirmed by exported tables;
  // a different value activates, but shows as a diff on every pull
  private static readonly intTypes: {[datatype: string]: string} = {
    "CHAR": "C", "CLNT": "C", "CUKY": "C", "LANG": "C",
    "DATS": "D", "TIMS": "T",
    "INT4": "X", "RAW": "X",
    "DEC": "P", "CURR": "P",
    "STRG": "g", "SSTR": "g", "RSTR": "y",
  };

  private runTable(obj: Objects.Table, file: IFile): Issue[] {
    const issues: Issue[] = [];
    for (const field of obj.getFields() ?? []) {
      if (field.DATATYPE === "QUAN" && (!field.REFTABLE?.trim() || !field.REFFIELD?.trim())) {
        const message = `QUAN field ${field.FIELDNAME} must have REFTABLE and REFFIELD set`;
        issues.push(Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.severity));
      }

      const expected = field.DATATYPE ? XMLConsistency.intTypes[field.DATATYPE] : undefined;
      if (expected !== undefined && field.INTTYPE !== undefined && field.INTTYPE !== expected) {
        const message = `Field ${field.FIELDNAME}: INTTYPE "${field.INTTYPE}" does not match DATATYPE ${field.DATATYPE}, ` +
          `abapGit serializes "${expected}"`;
        issues.push(Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.severity));
      }
    }

    if (obj.getTableCategory() === Objects.TableCategory.Transparent) {
      // Confirmed reserved database field names, see issue #4331, DAY and HOUR reported by activation.
      // TRESE also contains names such as TEXT and LENGTH which are allowed here.
      const reservedFieldNames = ["ZONE", "HANDLER", "SECTION", "PARAMETER", "DAY", "HOUR"];
      for (const field of obj.getFields() ?? []) {
        if (reservedFieldNames.includes(field.FIELDNAME.toUpperCase())) {
          issues.push(Issue.atRow(file, 1, `Table field name "${field.FIELDNAME}" is reserved`,
                                  this.getMetadata().key, this.conf.severity));
        }
      }
      if (!obj.getDeliveryClass()?.trim()) {
        const message = `Transparent table must have delivery class(CONTFLAG in DD02V) set`;
        issues.push(Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.transparentTableSeverity));
      }
      if (!obj.getSizeCategory()?.trim()) {
        const message = `Transparent table must have size category(TABKAT in DD09L) set`;
        issues.push(Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.transparentTableSeverity));
      }
    }

    return issues;
  }
}
