import * as Types from "../abap/types/basic";
import {AbstractObject} from "./_abstract_object";
import {xmlToArray} from "../xml_utils";
import {IRegistry} from "../_iregistry";
import {DDIC} from "../ddic";
import {DDICTypeCache} from "../ddic_type_cache";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {IObjectAndToken} from "../_iddic_references";

enum ViewClass {
  ExternalView = "X",
}

export class View extends AbstractObject {
  private readonly typeCache = new DDICTypeCache();
  private parsedData: {
    header: {
      VIEWCLASS: string,
      DDTEXT: string,
    },
    fields: {
      VIEWFIELD: string,
      TABNAME: string,
      FIELDNAME: string,
      KEYFLAG: string,
      EXVDATATYPE?: string,
      EXVFLENGTH?: string,
      EXVDECIMALS?: string,
    }[],
    join: {
      LTAB: string,
      LFIELD: string,
      OPERATOR: string,
      RTAB: string,
      RFIELD: string,
    }[]} | undefined;

  public getType(): string {
    return "VIEW";
  }

  public getAllowedNaming() {
    return {
      maxLength: 16,
      allowNamespace: true,
    };
  }

  public getFields() {
    if (this.parsedData === undefined) {
      this.parseXML();
    }
    return this.parsedData?.fields;
  }

  public getJoin() {
    if (this.parsedData === undefined) {
      this.parseXML();
    }
    return this.parsedData?.join;
  }

  public setDirty(): void {
    this.parsedData = undefined;
    this.typeCache.clear();
    super.setDirty();
  }

  /** only the lookup state of the last type built, the type is built on every read */
  public getDDICTypeCache(): DDICTypeCache {
    return this.typeCache;
  }

  public parseType(reg: IRegistry): AbstractType {
    if (this.parsedData === undefined) {
      this.parseXML();
    }
    if (this.parsedData === undefined) {
      return new Types.UnknownType("View, parser error", this.getName());
    }

    const components: Types.IStructureComponent[] = [];
    const references: IObjectAndToken[] = [];

    const ddic = new DDIC(reg);
    for (const field of this.parsedData.fields) {
      if (field.VIEWFIELD === "*" || field.VIEWFIELD === "-") {
        // ignore, this is a special case of old style .INCLUDE
        continue;
      } else if (this.parsedData.header.VIEWCLASS === ViewClass.ExternalView) {
        // for external views TABNAME is the view itself, the types are given directly in the xml
        let type: AbstractType = Types.VoidType.get("ExternalView");
        if (field.EXVDATATYPE !== undefined) {
          type = ddic.textToType({
            text: field.EXVDATATYPE,
            length: field.EXVFLENGTH,
            decimals: field.EXVDECIMALS,
            infoText: this.getName() + "-" + field.VIEWFIELD,
          });
        }
        components.push({
          name: field.VIEWFIELD,
          type: type});
        continue;
      } else if (field.TABNAME === this.getName()) {
        throw new Error("Unexpected self reference in view " + this.getName() + ", " + field.FIELDNAME + " " + field.FIELDNAME);
      }

      const lookup = ddic.lookupTableOrView(field.TABNAME);
      let found = lookup.type;
      if (lookup.object) {
        references.push({object: lookup.object});
      }
      if (field.VIEWFIELD === ".APPEND") {
// it is already expanded in the abapGit xml
        continue;
      }
      if (found instanceof Types.StructureType) {
        const s = found.getComponentByName(field.FIELDNAME);
        if (s === undefined) {
          found = new Types.UnknownType(field.FIELDNAME + " not found in " + field.TABNAME + ", VIEW parse type");
        } else {
          found = s;
        }
      }
      components.push({
        name: field.VIEWFIELD,
        type: found});
    }

    reg.getDDICReferences().setUsing(this, references);
    const type = components.length === 0
      ? new Types.UnknownType("View " + this.getName() + " does not contain any components")
      : new Types.StructureType(components, this.getName());
    return this.typeCache.set(type, ddic, false);
  }

  public listKeys(): string[] {
    if (this.parsedData === undefined) {
      this.parseXML();
    }

    const ret: string[] = [];
    for (const p of this.parsedData?.fields || []) {
      if (p.KEYFLAG === "X") {
        ret.push(p.FIELDNAME);
      }
    }
    return ret;
  }

  public getDescription(): string | undefined {
    if (this.parsedData === undefined) {
      this.parseXML();
    }
    return this.parsedData?.header.DDTEXT;
  }

///////////////

  private parseXML() {
    this.parsedData = {
      header: {
        VIEWCLASS: "",
        DDTEXT: "",
      },
      fields: [],
      join: [],
    };

    const parsed = super.parseRaw2();
    if (parsed === undefined || parsed.abapGit === undefined) {
      return;
    }

    const header = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD25V;
    this.parsedData.header = {
      VIEWCLASS: header?.VIEWCLASS || "",
      DDTEXT: header?.DDTEXT || "",
    };

    const fields = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD27P_TABLE;
    for (const field of xmlToArray(fields?.DD27P)) {
      if (typeof field?.VIEWFIELD !== "string"
          || typeof field?.TABNAME !== "string"
          || typeof field?.FIELDNAME !== "string") {
        continue;
      }
      this.parsedData.fields.push({
        VIEWFIELD: field.VIEWFIELD,
        TABNAME: field.TABNAME,
        FIELDNAME: field.FIELDNAME,
        KEYFLAG: field.KEYFLAG,
        EXVDATATYPE: typeof field.EXVDATATYPE === "string" && field.EXVDATATYPE !== "" ? field.EXVDATATYPE : undefined,
        EXVFLENGTH: typeof field.EXVFLENGTH === "string" ? field.EXVFLENGTH : undefined,
        EXVDECIMALS: typeof field.EXVDECIMALS === "string" ? field.EXVDECIMALS : undefined,
      });
    }

    const join = parsed?.abapGit?.["asx:abap"]?.["asx:values"]?.DD28J_TABLE;
    for (const j of xmlToArray(join?.DD28J)) {
      this.parsedData.join.push({
        LTAB: j.LTAB,
        LFIELD: j.LFIELD,
        OPERATOR: j.OPERATOR,
        RTAB: j.RTAB,
        RFIELD: j.RFIELD,
      });
    }
  }

}
