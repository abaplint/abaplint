import {xmlToArray} from "../xml_utils";
import {AbstractObject} from "./_abstract_object";
import {Interface} from "./interface";
import {Class} from "./class";
import {DataElement} from "./data_element";
import {Table} from "./table";
import {TableType} from "./table_type";
import {MemoryFile} from "../files/memory_file";
import {IRegistry} from "../_iregistry";
import {ABAPRelease, LanguageVersion} from "../version";
import {IParseResult} from "./_iobject";

interface ProxyDataItem {
  OBJECT?: string;
  OBJ_NAME?: string;
  OBJECT1?: string;
  OBJ_NAME1?: string;
  OBJECT2?: string;
  OBJ_NAME2?: string;
  OBJECT_R?: string;
  OBJ_NAME_R?: string;
  R3_TYPE?: string;
  R3_NAME?: string;
  R3_TEXT?: string;
  R3_SEQNUM?: string;
  R3_DATATYP?: string;
  R3_LENGTH?: string;
  R3_DECIMAL?: string;
  R3_DTREF?: string;
  R3_INCLUDE?: string;
  IFR_TYPE?: string;
  IFR_NAME?: string;
  IFR_XSDTYP?: string;
  IFR_LENGTH?: string;
  IFR_MAXLEN?: string;
  IFR_SCALE?: string;
  CATEGORY?: string;
}

interface ProxyHeader {
  OBJECT?: string;
  OBJ_NAME?: string;
  CATEGORY?: string;
}

interface ParsedProxy {
  header: ProxyHeader | undefined;
  proxyData: ProxyDataItem[];
}

/** a built-in DDIC type, as given in DATATYPE, LENG and DECIMALS of the DDIC XML */
interface DDICBuiltIn {
  datatype: string;
  leng?: number;
  decimals?: number;
}

/** the DDIC reference of a field or line type, "S" structure, "E" data element, "L" table type */
interface DDICReference {
  kind: "S" | "E" | "L";
  name: string;
}

const MAIN_TYPES = ["INTF", "CLAS", "DTEL", "TABL", "TTYP"];

// R3_DTREF points to a data element delivered by SAP for XSD types without own facets,
// the ones known here are given as their built-in type, the others are referenced by name
const XSD_DATA_ELEMENTS: {[name: string]: DDICBuiltIn} = {
  "XSDANY": {datatype: "RSTR"},
  "XSDBOOLEAN": {datatype: "CHAR", leng: 1},
  "XSDDATE_D": {datatype: "DATS"},
  "XSDTIME_T": {datatype: "TIMS"},
  "XSDDATETIME_Z": {datatype: "DEC", leng: 15},
  "XSDDATETIME_LONG_Z": {datatype: "DEC", leng: 21, decimals: 7},
};

/** SPRX, proxy objects, the DDIC types, consumer proxy classes and server proxy interfaces
 *  generated from them are added to the registry as dependencies */
export class ProxyObject extends AbstractObject {
  private parsedXML: ParsedProxy | undefined;
  /** set when the generated objects of the current parse are added to the registry */
  private registered = false;
  /** the objects added to the registry, to remove the ones no longer generated */
  private generated: {type: string, name: string}[] = [];

  public getType(): string {
    return "SPRX";
  }

  public getAllowedNaming() {
    return {
      maxLength: 34,
      allowNamespace: true,
    };
  }

  public getDescription(): string | undefined {
    this.parseXMLOnce();
    return this.findMainItem()?.R3_TEXT;
  }

  public setDirty(): void {
    this.parsedXML = undefined;
    this.registered = false;
    super.setDirty();
  }

  public parse(release?: ABAPRelease, globalMacros?: readonly string[], reg?: IRegistry,
               languageVersion?: LanguageVersion): IParseResult {
    if (this.parsedXML !== undefined && (reg === undefined || this.registered === true)) {
      return {updated: false, runtime: 0};
    }

    const start = Date.now();
    this.parseXMLOnce();
    this.dirty = false;
    if (reg) {
      this.register(reg, release, globalMacros, languageVersion);
    }
    const end = Date.now();

    return {updated: true, runtime: end - start};
  }

  /** removes the generated objects from the registry, called when the proxy object is removed */
  public removeGeneratedObjects(reg: IRegistry): void {
    for (const g of this.generated) {
      const obj = reg.getObject(g.type, g.name);
      if (obj !== undefined && reg.isDependency(obj)) {
        reg.removeDependency(obj);
      }
    }
    this.generated = [];
    this.registered = false;
  }

  /** the registry is used to decide if SAP standard types can be referenced, without it they are assumed void */
  public generateABAPObjects(reg?: IRegistry): AbstractObject[] {
    this.parseXMLOnce();

    const main = this.findMainItem();
    if (main === undefined || typeof main.R3_NAME !== "string") {
      return [];
    }

    switch (main.R3_TYPE) {
      case "INTF":
        return [this.generateInterface(main)];
      case "CLAS":
        return [this.generateClass(main, reg)];
      case "DTEL":
        return [this.generateDataElement(main)];
      case "TABL":
        return [this.generateTable(main)];
      case "TTYP":
        return [this.generateTableType(main)];
      default:
        return [];
    }
  }

////////////////////

  private register(reg: IRegistry, release?: ABAPRelease, globalMacros?: readonly string[], languageVersion?: LanguageVersion) {
    const objects = this.generateABAPObjects(reg);
    const keys = new Set(objects.map(o => o.getType() + " " + o.getName()));

    for (const g of this.generated) {
      if (keys.has(g.type + " " + g.name) === false) {
        const stale = reg.getObject(g.type, g.name);
        if (stale !== undefined && reg.isDependency(stale)) {
          reg.removeDependency(stale);
        }
      }
    }

    this.generated = [];
    for (const obj of objects) {
      const existing = reg.getObject(obj.getType(), obj.getName());
      if (existing !== undefined && reg.isDependency(existing) === false) {
        // a real object with the same name takes precedence over the generated one
        continue;
      }
      reg.addDependencies(obj.getFiles());
      this.generated.push({type: obj.getType(), name: obj.getName()});

      // objects added while the registry is parsing might not be visited by the registry, so parse them here
      if (release !== undefined) {
        reg.getObject(obj.getType(), obj.getName())?.parse(release, globalMacros, reg, languageVersion);
      }
    }

    this.registered = true;
  }

  private parseXMLOnce(): void {
    if (this.parsedXML === undefined) {
      this.parsedXML = this.parseXML();
    }
  }

  private parseXML(): ParsedProxy {
    const result: ParsedProxy = {header: undefined, proxyData: []};
    const parsed = super.parseRaw2();

    if (parsed === undefined
        || parsed.abapGit === undefined
        || parsed.abapGit?.["asx:abap"]?.["asx:values"] === undefined) {
      return result;
    }

    const values = parsed?.abapGit?.["asx:abap"]?.["asx:values"];
    result.header = xmlToArray(values.PROXY_HEADER?.item)[0];
    result.proxyData = xmlToArray(values.PROXY_DATA?.item);

    return result;
  }

  /** the row describing the generated object itself, other rows of the same R3_TYPE can occur,
   *  eg. a server proxy lists its implementing class, which is a normal object and not generated */
  private findMainItem(): ProxyDataItem | undefined {
    const data = this.parsedXML?.proxyData ?? [];
    const header = this.parsedXML?.header;

    if (header?.OBJECT !== undefined && header.OBJ_NAME !== undefined) {
      const found = data.find(i => i.R3_TYPE === header.OBJECT && i.R3_NAME === header.OBJ_NAME);
      if (found) {
        return found;
      }
    }

    return data.find(i => MAIN_TYPES.includes(i.R3_TYPE ?? "") && i.R3_TYPE === i.OBJECT && i.R3_NAME === i.OBJ_NAME)
      ?? data.find(i => MAIN_TYPES.includes(i.R3_TYPE ?? ""));
  }

  /** the rows belonging to the main object, OBJECT and OBJ_NAME are not checked when missing */
  private findRows(main: ProxyDataItem, r3Type: string): ProxyDataItem[] {
    return (this.parsedXML?.proxyData ?? []).filter(i => i.R3_TYPE === r3Type
      && (i.OBJECT === undefined || i.OBJECT === main.R3_TYPE)
      && (i.OBJ_NAME === undefined || i.OBJ_NAME === main.R3_NAME));
  }

////////////////////

  private generateInterface(main: ProxyDataItem): Interface {
    const name = main.R3_NAME!.toLowerCase();

    let code = `INTERFACE ${name} PUBLIC.\n`;
    for (const method of this.findRows(main, "METH")) {
      code += this.buildMethodDefinition(main, method, "  ", []);
    }
    code += `ENDINTERFACE.`;

    const intf = new Interface(name.toUpperCase());
    intf.addFile(new MemoryFile(`${this.filename(name)}.intf.abap`, code));
    return intf;
  }

  private generateClass(main: ProxyDataItem, reg: IRegistry | undefined): Class {
    const category = main.CATEGORY ?? this.parsedXML?.header?.CATEGORY;
    if (category === "ifmfaultm") {
      return this.generateFaultClass(main, reg);
    }

    const name = main.R3_NAME!.toLowerCase();
    const methods = this.findRows(main, "METH").filter(m => this.methodName(m) !== undefined);

    const superClass = this.exists(reg, "CLAS", "CL_PROXY_CLIENT") ? " INHERITING FROM cl_proxy_client" : "";
    const destinationType = this.isResolvable(reg, "INTF", "IF_PROXY_DESTINATION") ? "REF TO if_proxy_destination" : "REF TO object";
    const portType = this.isResolvable(reg, "DTEL", "PRX_LOGICAL_PORT_NAME") ? "prx_logical_port_name" : "csequence";

    let code = `CLASS ${name} DEFINITION PUBLIC${superClass} CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING
        destination TYPE ${destinationType} OPTIONAL
        logical_port_name TYPE ${portType} OPTIONAL
        PREFERRED PARAMETER logical_port_name
      RAISING
        cx_ai_system_fault.\n`;
    for (const method of methods) {
      code += this.buildMethodDefinition(main, method, "    ", ["cx_ai_system_fault"]);
    }
    code += `ENDCLASS.\n\nCLASS ${name} IMPLEMENTATION.\n`;
    code += `  METHOD constructor.\n  ENDMETHOD.\n`;
    for (const method of methods) {
      code += `  METHOD ${this.methodName(method)}.\n  ENDMETHOD.\n`;
    }
    code += `ENDCLASS.`;

    const clas = new Class(name.toUpperCase());
    clas.addFile(new MemoryFile(`${this.filename(name)}.clas.abap`, code));
    return clas;
  }

  /** fault messages, exception classes with the fault data as attributes, given by the ATTR rows, plus the
   *  attributes SAP adds to every fault class, and a constructor setting them, like the classes SAP generates */
  private generateFaultClass(main: ProxyDataItem, reg: IRegistry | undefined): Class {
    const name = main.R3_NAME!.toLowerCase();

    // the first super class which exists, else the void CX_AI_APPLICATION_FAULT: without the standard exception
    // classes every class inheriting from them fails the syntax check, generated or not, but CATCH still works
    let superClass = "cx_ai_application_fault";
    if (this.exists(reg, "CLAS", "CX_AI_APPLICATION_FAULT") === false && this.exists(reg, "CLAS", "CX_STATIC_CHECK")) {
      superClass = "cx_static_check";
    } else if (this.isResolvable(reg, "CLAS", "CX_AI_APPLICATION_FAULT") === false) {
      superClass = "";
    }

    const attributes: {name: string, type: string}[] = [];
    for (const attr of this.sortBySeqnum(this.findRows(main, "ATTR"))) {
      const attrName = this.paramName(attr);
      const attrType = attr.OBJ_NAME_R?.toLowerCase();
      if (attrName !== undefined && attrType !== undefined) {
        attributes.push({name: attrName, type: attrType});
      }
    }
    for (const standard of [
      {name: "automatic_retry", type: "prx_automatic_retry", kind: "DTEL"},
      {name: "controller", type: "prxctrltab", kind: "TTYP"},
      {name: "no_retry", type: "prx_no_retry", kind: "DTEL"},
      {name: "wf_triggered", type: "prx_workflow_triggered", kind: "DTEL"}]) {
      if (attributes.some(a => a.name === standard.name) === false && this.isResolvable(reg, standard.kind, standard.type)) {
        attributes.push(standard);
      }
    }
    attributes.sort((a, b) => a.name.localeCompare(b.name));

    let code = `CLASS ${name} DEFINITION PUBLIC${superClass ? " INHERITING FROM " + superClass : ""} CREATE PUBLIC.
  PUBLIC SECTION.
`;
    for (const a of attributes) {
      code += `    DATA ${a.name} TYPE ${a.type} READ-ONLY.
`;
    }
    let implementation = "";
    if (superClass !== "") {
      code += `    METHODS constructor
      IMPORTING
        textid LIKE textid OPTIONAL
        previous LIKE previous OPTIONAL`;
      for (const a of attributes) {
        code += `
        ${a.name} TYPE ${a.type} OPTIONAL`;
      }
      code += `.
`;
      implementation = `  METHOD constructor.
    super->constructor( textid = textid previous = previous ).
`
        + attributes.map(a => `    me->${a.name} = ${a.name}.
`).join("")
        + `  ENDMETHOD.
`;
    }
    code += `ENDCLASS.

CLASS ${name} IMPLEMENTATION.
${implementation}ENDCLASS.`;

    const clas = new Class(name.toUpperCase());
    clas.addFile(new MemoryFile(`${this.filename(name)}.clas.abap`, code));
    return clas;
  }

  /** PAIM rows are importing, PAEX exporting, EXCE rows refer to the exception classes of the fault messages */
  private buildMethodDefinition(main: ProxyDataItem, method: ProxyDataItem, indent: string, raising: string[]): string {
    const methodName = this.methodName(method);
    if (methodName === undefined) {
      return "";
    }

    const parameters = (r3Type: string) => this.findRows(main, r3Type)
      .filter(i => i.OBJ_NAME1 === method.OBJ_NAME1)
      .map(i => ({name: this.paramName(i), type: i.OBJ_NAME_R?.toLowerCase()}))
      .filter(p => p.name !== undefined && p.type !== undefined);

    const importing = parameters("PAIM");
    const exporting = parameters("PAEX");
    const exceptions = this.findRows(main, "EXCE")
      .filter(i => i.OBJ_NAME1 === method.OBJ_NAME1 && typeof i.OBJ_NAME_R === "string")
      .map(i => i.OBJ_NAME_R!.toLowerCase());
    // the specific exceptions first, a subclass cannot be listed after its super class
    const allRaising = [...exceptions, ...raising];

    const lines: string[] = [`${indent}METHODS ${methodName}`];
    if (importing.length > 0) {
      lines.push(`${indent}  IMPORTING`);
      for (const p of importing) {
        lines.push(`${indent}    ${p.name} TYPE ${p.type}`);
      }
    }
    if (exporting.length > 0) {
      lines.push(`${indent}  EXPORTING`);
      for (const p of exporting) {
        lines.push(`${indent}    ${p.name} TYPE ${p.type}`);
      }
    }
    if (allRaising.length > 0) {
      lines.push(`${indent}  RAISING`);
      for (const r of allRaising) {
        lines.push(`${indent}    ${r}`);
      }
    }

    return lines.join("\n") + ".\n";
  }

  private methodName(method: ProxyDataItem): string | undefined {
    return typeof method.R3_NAME === "string" ? method.R3_NAME.toLowerCase() : undefined;
  }

  /** the parameter name is in OBJ_NAME2, eg. OUTPUT for the importing parameter of a consumer proxy */
  private paramName(item: ProxyDataItem): string | undefined {
    const name = typeof item.OBJ_NAME2 === "string" ? item.OBJ_NAME2 : item.R3_NAME;
    return typeof name === "string" ? name.toLowerCase() : undefined;
  }

////////////////////

  private generateDataElement(main: ProxyDataItem): DataElement {
    const name = main.R3_NAME!.toUpperCase();
    // a data element referring to another data element(OBJ_NAME_R) also gives the built-in type in
    // R3_DATATYP or R3_DTREF in the samples looked at, the XSD type is the fallback
    const type = this.builtInType(main) ?? this.xsdType(main);

    const xml = this.ddicXML("LCL_OBJECT_DTEL", `
   <DD04V>
    <ROLLNAME>${this.escape(name)}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>${this.escape(main.R3_TEXT ?? "")}</DDTEXT>
${this.builtInXML(type, "    ")}
   </DD04V>`);

    const dtel = new DataElement(name);
    dtel.addFile(new MemoryFile(`${this.filename(name)}.dtel.xml`, xml));
    return dtel;
  }

  private generateTable(main: ProxyDataItem): Table {
    const name = main.R3_NAME!.toUpperCase();

    let fields = "";
    for (const field of this.sortBySeqnum(this.findRows(main, "FIEL"))) {
      const fieldName = (field.R3_NAME ?? field.OBJ_NAME2)?.toUpperCase();
      const ref = this.ddicReference(field);

      let content: string;
      if (field.R3_INCLUDE === "X" && ref?.kind === "S") {
        content = `<FIELDNAME>.INCLUDE</FIELDNAME>\n     <PRECFIELD>${this.escape(ref.name)}</PRECFIELD>`;
      } else if (fieldName === undefined) {
        continue;
      } else if (ref) {
        content = `<FIELDNAME>${this.escape(fieldName)}</FIELDNAME>
     <ROLLNAME>${this.escape(ref.name)}</ROLLNAME>
     <COMPTYPE>${ref.kind}</COMPTYPE>`;
      } else {
        content = `<FIELDNAME>${this.escape(fieldName)}</FIELDNAME>
${this.builtInXML(this.xsdType(field), "     ")}`;
      }
      fields += `    <DD03P>\n     ${content}\n    </DD03P>\n`;
    }

    if (fields === "") {
      // assumption, the proxy data lists no fields for an empty message, a DDIC structure needs a component, the
      // CONTROLLER component SAP adds to proxy structures is used, PRXCTRLTAB is void if not a dependency
      fields = `    <DD03P>
     <FIELDNAME>CONTROLLER</FIELDNAME>
     <ROLLNAME>PRXCTRLTAB</ROLLNAME>
     <COMPTYPE>L</COMPTYPE>
    </DD03P>
`;
    }

    const xml = this.ddicXML("LCL_OBJECT_TABL", `
   <DD02V>
    <TABNAME>${this.escape(name)}</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>${this.escape(main.R3_TEXT ?? "")}</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
${fields}   </DD03P_TABLE>`);

    const tabl = new Table(name);
    tabl.addFile(new MemoryFile(`${this.filename(name)}.tabl.xml`, xml));
    return tabl;
  }

  /** the proxy data has no key information, so it is a standard table with default key */
  private generateTableType(main: ProxyDataItem): TableType {
    const name = main.R3_NAME!.toUpperCase();
    const ref = this.ddicReference(main);

    const row = ref
      ? `    <ROWTYPE>${this.escape(ref.name)}</ROWTYPE>\n    <ROWKIND>${ref.kind}</ROWKIND>`
      : this.builtInXML(this.xsdType(main), "    ");

    const xml = this.ddicXML("LCL_OBJECT_TTYP", `
   <DD40V>
    <TYPENAME>${this.escape(name)}</TYPENAME>
    <DDLANGUAGE>E</DDLANGUAGE>
${row}
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
    <DDTEXT>${this.escape(main.R3_TEXT ?? "")}</DDTEXT>
   </DD40V>`);

    const ttyp = new TableType(name);
    ttyp.addFile(new MemoryFile(`${this.filename(name)}.ttyp.xml`, xml));
    return ttyp;
  }

  /** the type of a field or line type, OBJECT_R and OBJ_NAME_R refer to another proxy type, else the built-in type is used,
   *  an R3_DTREF not known as built-in type is referenced as data element. Undefined means the built-in XSD fallback applies */
  private ddicReference(item: ProxyDataItem): DDICReference | undefined {
    if (typeof item.OBJ_NAME_R === "string" && item.OBJ_NAME_R !== "") {
      switch (item.OBJECT_R) {
        case "TABL":
          return {kind: "S", name: item.OBJ_NAME_R.toUpperCase()};
        case "TTYP":
          return {kind: "L", name: item.OBJ_NAME_R.toUpperCase()};
        case "DTEL":
          return {kind: "E", name: item.OBJ_NAME_R.toUpperCase()};
        default:
          break;
      }
    }
    if (this.builtInType(item) !== undefined) {
      return undefined;
    }
    if (typeof item.R3_DTREF === "string" && item.R3_DTREF !== "") {
      return {kind: "E", name: item.R3_DTREF.toUpperCase()};
    }
    return undefined;
  }

  /** R3_DATATYP with R3_LENGTH and R3_DECIMAL, these are DDIC types, or a known R3_DTREF */
  private builtInType(item: ProxyDataItem): DDICBuiltIn | undefined {
    const datatype = item.R3_DATATYP?.toUpperCase();
    if (datatype !== undefined && datatype !== "") {
      // the length is not always in R3_LENGTH, the IFR columns are a fallback
      const leng = this.toNumber(item.R3_LENGTH) ?? this.toNumber(item.IFR_LENGTH) ?? this.toNumber(item.IFR_MAXLEN);
      switch (datatype) {
        case "CHAR":
        case "NUMC":
        case "SSTR":
          return leng === undefined ? {datatype: "STRG"} : {datatype, leng};
        case "RAW":
          return leng === undefined ? {datatype: "RSTR"} : {datatype, leng};
        case "DEC":
        case "CURR":
        case "QUAN":
          return {datatype, leng: leng ?? 31, decimals: this.toNumber(item.R3_DECIMAL) ?? 0};
        case "FLTP":
          return {datatype, leng: 16};
        default:
          return {datatype, leng};
      }
    }

    const dtref = item.R3_DTREF?.toUpperCase();
    if (dtref !== undefined && XSD_DATA_ELEMENTS[dtref] !== undefined) {
      return XSD_DATA_ELEMENTS[dtref];
    }

    return undefined;
  }

  /** IFR_XSDTYP, used when the row gives no R3 type, mapped like the XSD data elements of SAP */
  private xsdType(item: ProxyDataItem): DDICBuiltIn {
    const builtIn = this.builtInType(item);
    if (builtIn) {
      return builtIn;
    }

    switch (item.IFR_XSDTYP) {
      case "boolean":
        return {datatype: "CHAR", leng: 1};
      case "date":
        return {datatype: "DATS"};
      case "time":
        return {datatype: "TIMS"};
      case "dateTime":
        return {datatype: "DEC", leng: 15};
      case "decimal": {
        // assumption, without facets the decimals are not known, a scale of -2 means not given
        const scale = this.toNumber(item.IFR_SCALE);
        return {datatype: "DEC", leng: 31, decimals: scale !== undefined && scale >= 0 ? scale : 14};
      }
      case "int":
      case "integer":
      case "long":
      case "short":
      case "byte":
      case "unsignedInt":
      case "unsignedShort":
      case "unsignedByte":
      case "nonNegativeInteger":
      case "positiveInteger":
        return {datatype: "INT4"};
      case "double":
      case "float":
        return {datatype: "FLTP", leng: 16};
      case "base64Binary":
      case "hexBinary":
      case "any":
      case "anyType":
        return {datatype: "RSTR"};
      default:
        // string, normalizedString, token, anyURI, ID and unknown types
        return {datatype: "STRG"};
    }
  }

  private builtInXML(type: DDICBuiltIn, indent: string): string {
    const lines = [`${indent}<DATATYPE>${type.datatype}</DATATYPE>`];
    if (type.leng !== undefined) {
      lines.push(`${indent}<LENG>${type.leng.toString().padStart(6, "0")}</LENG>`);
    }
    if (type.decimals !== undefined) {
      lines.push(`${indent}<DECIMALS>${type.decimals.toString().padStart(6, "0")}</DECIMALS>`);
    }
    return lines.join("\n");
  }

  private ddicXML(serializer: string, values: string): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="${serializer}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>${values}
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

////////////////////

  /** a super class must exist, the methods of a class with a void super class are not found */
  private exists(reg: IRegistry | undefined, type: string, name: string): boolean {
    return reg?.getObject(type, name) !== undefined;
  }

  /** SAP standard types are only referenced when they exist or are void, without registry they are assumed void */
  private isResolvable(reg: IRegistry | undefined, type: string, name: string): boolean {
    if (reg === undefined) {
      return true;
    }
    return reg.getObject(type, name) !== undefined || reg.inErrorNamespace(name) === false;
  }

  private sortBySeqnum(items: ProxyDataItem[]): ProxyDataItem[] {
    return items
      .map((item, index) => ({item, index, seq: this.toNumber(item.R3_SEQNUM) ?? Number.MAX_SAFE_INTEGER}))
      .sort((a, b) => a.seq - b.seq || a.index - b.index)
      .map(s => s.item);
  }

  private toNumber(value: string | undefined): number | undefined {
    if (value === undefined || value === "") {
      return undefined;
    }
    const parsed = parseInt(value, 10);
    return isNaN(parsed) ? undefined : parsed;
  }

  /** abapGit filenames, namespaces use # */
  private filename(name: string): string {
    return name.toLowerCase().replace(/\//g, "#");
  }

  private escape(value: string): string {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

}
