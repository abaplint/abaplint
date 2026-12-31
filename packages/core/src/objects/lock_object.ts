import {UnknownType, VoidType} from "../abap/types/basic";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {DDIC} from "../ddic";
import {IObjectAndToken} from "../_iddic_references";
import {IRegistryLookup} from "../_iregistry";
import {AbstractObject} from "./_abstract_object";
import {IAllowedNaming} from "./_iobject";
import {xmlToArray} from "../xml_utils";

export class LockObject extends AbstractObject {
  private parsedXML: {
    primaryTable?: string,
    description?: string,
    parameters?: {
      VIEWFIELD: string,
      TABNAME?: string,
      FIELDNAME?: string,
    }[],
  } | undefined;

  public getType(): string {
    return "ENQU";
  }

  public getAllowedNaming(): IAllowedNaming {
    return {
      maxLength: 16,
      customRegex: /^(\/[A-Z_\d]{3,8}\/)?E[A-Z0-9_]+$/i,
      allowNamespace: true,
    };
  }

  public setDirty(): void {
    this.parsedXML = undefined;
    super.setDirty();
  }

  public getPrimaryTable(): string | undefined {
    this.parse();
    return this.parsedXML?.primaryTable;
  }

  public getParameters() {
    this.parse();
    return this.parsedXML?.parameters;
  }

  public parseType(reg: IRegistryLookup): AbstractType {
    this.parse();

    const references: IObjectAndToken[] = [];
    const ddic = new DDIC(reg);

    if (this.parsedXML?.primaryTable) {
      const found = ddic.lookupTableOrView2(this.parsedXML.primaryTable);
      if (found) {
        references.push({object: found});
        reg.getDDICReferences().setUsing(this, references);
        return found.parseType(reg);
      } else if (ddic.inErrorNamespace(this.parsedXML.primaryTable)) {
        return new UnknownType(this.parsedXML.primaryTable + " not found");
      } else {
        return VoidType.get(this.parsedXML.primaryTable);
      }
    } else {
      return new UnknownType("Parsing error");
    }
  }

  public parse() {
    if (this.parsedXML) {
      return {updated: false, runtime: 0};
    }

    const start = Date.now();
    this.parsedXML = {};
    this.dirty = false;
    const parsed = super.parseRaw2();

    if (parsed === undefined
        || parsed.abapGit === undefined
        || parsed.abapGit?.["asx:abap"]?.["asx:values"] === undefined) {
      return {updated: false, runtime: 0};
    }

    this.parsedXML.primaryTable = parsed.abapGit?.["asx:abap"]?.["asx:values"]?.DD25V?.ROOTTAB;
    this.parsedXML.description = parsed.abapGit?.["asx:abap"]?.["asx:values"]?.DD25V?.DDTEXT;

    this.parsedXML.parameters = [];
    const parameters = parsed.abapGit?.["asx:abap"]?.["asx:values"]?.DD27P_TABLE;
    for (const parameter of xmlToArray(parameters?.DD27P)) {
      if (typeof parameter?.VIEWFIELD !== "string") {
        continue;
      }
      this.parsedXML.parameters.push({
        VIEWFIELD: parameter.VIEWFIELD,
        TABNAME: parameter.TABNAME,
        FIELDNAME: parameter.FIELDNAME,
      });
    }

    const end = Date.now();
    return {updated: true, runtime: end - start};
  }

  public getDescription(): string | undefined {
    this.parse();
    return this.parsedXML?.description;
  }
}
