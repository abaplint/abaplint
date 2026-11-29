/* eslint-disable default-case */
import {IRegistry} from "./_iregistry";
import {AbstractType} from "./abap/types/basic/_abstract_type";
import {Domain} from "./objects/domain";
import {DataElement} from "./objects/data_element";
import {Table} from "./objects/table";
import {TableType} from "./objects/table_type";
import * as Types from "./abap/types/basic";
import {ABAPObject} from "./objects/_abap_object";
import {InfoClassDefinition} from "./abap/4_file_information/_abap_file_information";
import {ObjectReferenceType, UnknownType, VoidType} from "./abap/types/basic";
import {View} from "./objects/view";
import {CDSType, DataDefinition} from "./objects";
import {IObject} from "./objects/_iobject";
import {ABAPRelease, Release, releaseAtLeast} from "./version";
import {DDICObjectType, DDLS_BY_NAME} from "./_ddic_object_types";

export interface ILookupResult {
  type: AbstractType;
  object?: IObject;
}

/** the lookups that find the object: by its type and name, a CDS view also by its SQL view name and definition name */
export function findingLookups(obj: IObject): {type: string, name: string}[] {
  const ret = [{type: obj.getType(), name: obj.getName()}];
  if (obj instanceof DataDefinition) {
    ret.push(...ddlsNames(obj).map(name => ({type: DDLS_BY_NAME, name})));
  }
  return ret;
}

function ddlsNames(ddls: DataDefinition): string[] {
  return [ddls.getSQLViewName(), ddls.getDefinitionName()?.toUpperCase()].filter(name => name !== undefined);
}

export class DDIC {
  private readonly reg: IRegistry;
  private readonly owner: IObject | undefined;

  /** owner: the object whose type is built, its lookups are recorded, see IDDICTypeContext */
  public constructor(reg: IRegistry, owner?: IObject) {
    this.reg = reg;
    this.owner = owner;
  }

  // the class might be local with a local super class with a global exception class as super
  // todo: returns true for both local and global exception classes
  public isException(def: InfoClassDefinition | undefined, _obj: ABAPObject): boolean {
    if (def === undefined) {
      return false;
    }
    if (def.name.toUpperCase() === "CX_ROOT") {
      return true;
    }
    let superClassName = def.superClassName;
    if (superClassName === undefined) {
      return false;
    }

    let i = 0;
    // max depth, make sure not to hit cyclic super class defintions
    while (i++ < 10 && superClassName !== undefined) {
      // the class hierarchy, not a DDIC type, so not via getObject
      const found = this.reg.getObject("CLAS", superClassName) as ABAPObject | undefined;
      if (found === undefined) {
        break;
      }

      const superDef: InfoClassDefinition | undefined = found.getMainABAPFile()?.getInfo().getClassDefinitionByName(superClassName);
      if (superDef === undefined) {
        break;
      }

      if (superDef.superClassName) {
        superClassName = superDef.superClassName;
      } else {
        break;
      }
    }

    // todo, this should check for "CX_ROOT"
    const isException = (superClassName?.match(/^.?cx_.*$/i) || superClassName?.match(/^\/.+\/cx_.*$/i)) ? true : false;

    return isException;
  }

  /** first release where the built-in ABAP type exists, undefined if it exists in all supported releases */
  public static builtinTypeRelease(name: string): ABAPRelease | undefined {
    switch (name.toUpperCase()) {
      case "INT8":
        return Release.v750;
      case "UTCLONG":
        return Release.v754;
      default:
        return undefined;
    }
  }

  public lookupBuiltinType(name: string, length?: number, decimals?: number, qualifiedName?: string): AbstractType | undefined {
    switch (name) {
      case "STRING":
        return Types.StringType.get({qualifiedName: qualifiedName || name});
      case "XSTRING":
        return Types.XStringType.get({qualifiedName: qualifiedName || name});
      case "D":
        /*
        if (length && length > 0) {
          throw new Error("Length for type D not possible");
        } else if (decimals && decimals > 0) {
          throw new Error("Decimals for type D not possible");
        }
        */
        return new Types.DateType({qualifiedName: qualifiedName || name});
      case "T":
        /*
        if (length && length > 0) {
          throw new Error("Length for type T not possible");
        } else if (decimals && decimals > 0) {
          throw new Error("Decimals for type T not possible");
        }
        */
        return new Types.TimeType({qualifiedName: qualifiedName || name});
      case "XSEQUENCE":
        return new Types.XSequenceType({qualifiedName: qualifiedName});
      case "CLIKE":
        return Types.CLikeType.get();
      case "DECFLOAT":
        return new Types.DecFloatType({qualifiedName: qualifiedName});
      case "ANY":
        return Types.AnyType.get({qualifiedName: qualifiedName});
      case "SIMPLE":
        return Types.SimpleType.get();
      case "%_C_POINTER":
        return new Types.HexType(8, qualifiedName);
      case "TABLE":
        return new Types.TableType(Types.AnyType.get(), {withHeader: false, keyType: Types.TableKeyType.default});
      case "DATA":
        return new Types.DataType({qualifiedName: qualifiedName});
      case "NUMERIC":
        return new Types.NumericGenericType({qualifiedName: qualifiedName});
      case "UTCLONG": // release checked by check_syntax, see DDIC.builtinTypeRelease
        return new Types.UTCLongType({qualifiedName: qualifiedName});
      case "DECFLOAT16":
        return new Types.DecFloat16Type({qualifiedName: qualifiedName});
      case "DECFLOAT34":
        return new Types.DecFloat34Type({qualifiedName: qualifiedName});
      case "CSEQUENCE":
        return new Types.CSequenceType({qualifiedName: qualifiedName});
      case "I":
        return Types.IntegerType.get({qualifiedName: qualifiedName || name});
      case "INT8": // release checked by check_syntax, see DDIC.builtinTypeRelease
        return new Types.Integer8Type({qualifiedName: qualifiedName || name});
      case "F":
        /*
        if (length && length > 0) {
          throw new Error("Length for type F not possible");
        } else if (decimals && decimals > 0) {
          throw new Error("Decimals for type F not possible");
        }
        */
        return new Types.FloatType({qualifiedName: qualifiedName || name});
      case "P":
        if (length && decimals) {
          return new Types.PackedType(length, decimals, {qualifiedName: qualifiedName});
        } else if (length) {
          return new Types.PackedType(length, 0, {qualifiedName: qualifiedName});
        } else {
          return new Types.PackedType(8, decimals ?? 0, {qualifiedName: qualifiedName});
        }
      case "C":
        if (length) {
          return new Types.CharacterType(length, {qualifiedName: qualifiedName});
        } else {
          return new Types.CharacterType(1, {qualifiedName: qualifiedName});
        }
      case "X":
        if (length) {
          return new Types.HexType(length, qualifiedName);
        } else {
          return new Types.HexType(1, qualifiedName);
        }
      case "N":
        if (length) {
          return new Types.NumericType(length, qualifiedName);
        } else {
          return new Types.NumericType(1, qualifiedName);
        }
    }
    return undefined;
  }

  public inErrorNamespace(name: string | undefined): boolean {
    if (name === undefined) {
      return true;
    }
    return this.reg.inErrorNamespace(name);
  }

  public lookupObject(name: string): ILookupResult {
    const clas = this.getObject("CLAS", name);
    const globalClas = clas?.getIdentifier();
    if (globalClas) {
      return {
        type: new ObjectReferenceType(globalClas, {qualifiedName: name, RTTIName: "\\CLASS=" + name}),
        object: clas,
      };
    }
    const intf = this.getObject("INTF", name);
    const globalIntf = intf?.getIdentifier();
    if (globalIntf) {
      return {
        type: new ObjectReferenceType(globalIntf, {qualifiedName: name, RTTIName: "\\INTERFACE=" + name}),
        object: intf,
      };
    }
    if (this.inErrorNamespace(name) === true) {
      return {type: new UnknownType(name)};
    } else {
      return {type: VoidType.get(name)};
    }
  }

  public lookupNoVoid(name: string): ILookupResult | undefined {
    const foundTABL = this.getObject("TABL", name) as Table | undefined;
    if (foundTABL) {
      return {type: foundTABL.parseType(this.reg), object: foundTABL};
    }

    const foundVIEW = this.getObject("VIEW", name) as Table | undefined;
    if (foundVIEW) {
      return {type: foundVIEW.parseType(this.reg), object: foundVIEW};
    }

    const foundTTYP = this.getObject("TTYP", name) as TableType | undefined;
    if (foundTTYP) {
      return {type: foundTTYP.parseType(this.reg), object: foundTTYP};
    }

    const foundDTEL = this.getObject("DTEL", name) as DataElement | undefined;
    if (foundDTEL) {
      return {type: foundDTEL.parseType(this.reg), object: foundDTEL};
    }

    const foundDRTY = this.lookupCDSType(name);
    if (foundDRTY) {
      return foundDRTY;
    }

    const foundDDLS = this.lookupDDLS(name);
    if (foundDDLS) {
      return foundDDLS;
    }

    return undefined;
  }

  /** CDS type, DRTY: a CDS simple type or a CDS enumerated type */
  public lookupCDSType(name: string): ILookupResult | undefined {
    const found = this.getObject("DRTY", name) as CDSType | undefined;
    if (found) {
      return {type: found.parseType(this.reg), object: found};
    }
    return undefined;
  }

  public lookupDDLS(name?: string) {
    if (name === undefined) {
      return undefined;
    }

    const ddls = this.getDDLSByName(name);
    if (ddls) {
      return {type: ddls.parseType(this.reg), object: ddls};
    }
    return undefined;
  }

  /** lookup with voiding and unknown types */
  public lookup(name: string): ILookupResult {
    const found = this.lookupNoVoid(name);
    if (found) {
      return found;
    }

    if (this.reg.inErrorNamespace(name)) {
      return {type: new Types.UnknownType(name + " not found, lookup")};
    } else {
      return {type: Types.VoidType.get(name)};
    }
  }

  public lookupDomain(name: string, dataElement?: string, description?: string): ILookupResult {
    const found = this.getObject("DOMA", name) as Domain | undefined;
    if (found) {
      return {type: found.parseDomainType(this.reg, dataElement, description), object: found};
    } else if (this.reg.inErrorNamespace(name)) {
      return {type: new Types.UnknownType(name + ", lookupDomain"), object: undefined};
    } else {
      return {type: Types.VoidType.get(name), object: undefined};
    }
  }

  public lookupDataElement(name: string | undefined): ILookupResult {
    if (name === undefined) {
      return {type: new Types.UnknownType("undefined, lookupDataElement")};
    }
    const found = this.getObject("DTEL", name) as DataElement | undefined;
    if (found) {
      return {type: found.parseType(this.reg), object: found};
    } else if (this.reg.inErrorNamespace(name)) {
      return {type: new Types.UnknownType(name + " not found, lookupDataElement")};
    } else {
      return {type: Types.VoidType.get(name)};
    }
  }

  public lookupTableOrView(name: string | undefined): ILookupResult {
    if (name === undefined) {
      return {type: new Types.UnknownType("undefined, lookupTableOrView")};
    }
    const foundTABL = this.getObject("TABL", name) as Table | undefined;
    if (foundTABL) {
      return {type: foundTABL.parseType(this.reg), object: foundTABL};
    }
    const foundDDLS = this.lookupDDLS(name);
    if (foundDDLS) {
      return foundDDLS;
    }
    return this.lookupView(name);
  }

  /** this method only looks up the object, does not parse the type */
  public lookupTableOrView2(name: string | undefined): Table | DataDefinition | View | undefined {
    if (name === undefined) {
      return undefined;
    }
    const foundTABL = this.getObject("TABL", name) as Table | undefined;
    if (foundTABL) {
      return foundTABL;
    }
    const foundVIEW = this.getObject("VIEW", name) as View | undefined;
    if (foundVIEW) {
      return foundVIEW;
    }
    const foundDDLS = this.lookupDDLS(name);
    if (foundDDLS) {
      return foundDDLS.object;
    }
    return undefined;
  }

  public lookupTable(name: string | undefined): AbstractType {
    if (name === undefined) {
      return new Types.UnknownType("undefined, lookupTable");
    }
    const found = this.getObject("TABL", name) as Table | undefined;
    if (found) {
      return found.parseType(this.reg);
    } else if (this.reg.inErrorNamespace(name)) {
      return new Types.UnknownType(name + " not found, lookupTable");
    } else {
      return Types.VoidType.get(name);
    }
  }

  private lookupView(name: string | undefined): ILookupResult {
    if (name === undefined) {
      return {type: new Types.UnknownType("undefined, lookupView")};
    }
    const found = this.getObject("VIEW", name) as Table | undefined;
    if (found) {
      return {type: found.parseType(this.reg), object: found};
    } else if (this.reg.inErrorNamespace(name)) {
      return {type: new Types.UnknownType(name + " not found, lookupView")};
    } else {
      return {type: Types.VoidType.get(name)};
    }
  }

  public lookupTableType(name: string | undefined): ILookupResult {
    if (name === undefined) {
      return {type: new Types.UnknownType("undefined, lookupTableType")};
    }
    const found = this.getObject("TTYP", name) as TableType | undefined;
    if (found) {
      return {type: found.parseType(this.reg), object: found};
    } else if (this.reg.inErrorNamespace(name)) {
      return {type: new Types.UnknownType(name + " not found, lookupTableType")};
    } else {
      return {type: Types.VoidType.get(name)};
    }
  }

  // DDIC types newer than the configured release do not exist, open-abap supports them
  private beforeRelease(required: ABAPRelease): boolean {
    return !releaseAtLeast(this.reg.getConfig().getRelease(), required) && !this.reg.getConfig().isOpenABAP();
  }

  public textToType(input: {
      text: string | undefined,
      length: string | undefined,
      decimals: string | undefined,
      infoText: string,
      qualifiedName?: string,
      conversionExit?: string,
      ddicName?: string,
      description?: string,
    }): AbstractType {

// todo: support short strings, and length of different integers, NUMC vs CHAR, min/max length

    const extra = {
      qualifiedName: input.qualifiedName,
      conversionExit: input.conversionExit,
      ddicName: input.ddicName,
      description: input.description,
    };

    switch (input.text) {
      case "DEC":      // 1 <= len <= 31
      case "D16F":     // 1 <= len <= 31
      case "D16D":
      case "D34D":
      case "D34F":     // 1 <= len <= 31
      case "DF16_DEC": // 1 <= len <= 31
      case "DF34_DEC": // 1 <= len <= 31
      case "CURR":     // 1 <= len <= 31
      case "QUAN": {   // 1 <= len <= 31
        if (input.length === undefined) {
          return new Types.UnknownType(input.text + " unknown length, " + input.infoText, input.infoText);
        }
        const packedLength = Math.ceil((parseInt(input.length, 10) + 1) / 2);
        const decimals = input.decimals === undefined ? 0 : parseInt(input.decimals, 10);
        return new Types.PackedType(packedLength, decimals, extra);
      }
      case "ACCP":
        return new Types.CharacterType(6, extra); // YYYYMM
      case "LANG":
        return new Types.CharacterType(1, extra);
      case "CLNT":
        return new Types.CharacterType(3, extra);
      case "CUKY":
        return new Types.CharacterType(5, extra);
      case "UNIT":  // 2 <= len <= 3
        return new Types.CharacterType(3, extra);
      case "UTCL":
      case "UTCLONG":
        if (this.beforeRelease(Release.v754)) {
          return new Types.UnknownType(input.text + " requires 7.54", input.infoText);
        }
        return new Types.UTCLongType(extra);
      case "NUMC": // 1 <= len <= 255
        if (input.length === undefined) {
          return new Types.UnknownType(input.text + " unknown length", input.infoText);
        }
        return new Types.NumericType(parseInt(input.length, 10), extra);
      case "CHAR": // 1 <= len <= 30000 (1333 for table fields)
      case "LCHR": // 256 <= len <= 32000
        if (input.length === undefined) {
          return new Types.UnknownType(input.text + " unknown length", input.infoText);
        }
        return new Types.CharacterType(parseInt(input.length, 10), extra);
      case "RAW":  // 1 <= len <= 32000
      case "LRAW": // 256 <= len <= 32000
        if (input.length === undefined) {
          return new Types.UnknownType(input.text + " unknown length", input.infoText);
        }
        return new Types.HexType(parseInt(input.length, 10), extra);
      case "TIMN": // Native HANA
      case "TIMS":
        return new Types.TimeType(extra); //HHMMSS
      case "DECFLOAT16": // len = 16
      case "DECFLOAT34": // len = 34
      case "D16R":       // len = 16
      case "D34R":       // len = 34
      case "DF16_RAW":   // len = 16
      case "DF34_RAW":   // len = 34
      case "FLTP":       // len = 16
        if (input.length === undefined) {
          return new Types.UnknownType(input.text + " unknown length", input.infoText);
        }
        return new Types.FloatingPointType(parseInt(input.length, 10), extra);
      case "DATN": // Native HANA
      case "DATS":
        return new Types.DateType(extra); //YYYYMMDD
      case "INT1":
        return Types.IntegerType.get(extra, 1);
      case "INT2":
        return Types.IntegerType.get(extra, 2);
      case "INT4":
        return Types.IntegerType.get(extra);
      case "INT8":
        if (this.beforeRelease(Release.v750)) {
          return new Types.UnknownType(input.text + " requires 7.50", input.infoText);
        }
        return new Types.Integer8Type(extra);
      case "SSTR":    // 1 <= len <= 1333
      case "SSTRING": // 1 <= len <= 1333
      case "STRG":    // 256 <= len
      case "STRING":  // 256 <= len
        return Types.StringType.get(extra);
      case "RSTR":      // 256 <= len
      case "RAWSTRING": // 256 <= len
      case "GEOM_EWKB":
        return Types.XStringType.get(extra);
      case "D16S":
      case "D34S":
      case "DF16_SCL":
      case "DF34_SCL":
      case "PREC":
      case "VARC":
        return new Types.UnknownType(input.text + " is an obsolete data type", input.infoText);
      default:
        return new Types.UnknownType(input.text + " unknown basic ddic type", input.infoText);
    }
  }

  /** every registry read that DDIC types are resolved from, found or not, is recorded for the owner; its type is
   * limited to the object types whose changes set the owner dirty, see DDICTypeContext */
  private getObject(type: DDICObjectType, name: string | undefined): IObject | undefined {
    if (this.owner && name !== undefined) {
      this.reg.getDDICTypeContext().addLookup(this.owner, type, name);
    }
    return this.reg.getObject(type, name);
  }

  private getObjectsByType(type: DDICObjectType): Generator<IObject, void, undefined> {
    return this.reg.getObjectsByType(type);
  }

  /** a CDS view by its SQL view name or its definition name */
  private getDDLSByName(name: string): DataDefinition | undefined {
    if (this.owner) {
      this.reg.getDDICTypeContext().addLookup(this.owner, DDLS_BY_NAME, name);
    }
    const upper = name.toUpperCase();
    for (const obj of this.getObjectsByType("DDLS")) {
      const ddls = obj as DataDefinition;
      if (ddlsNames(ddls).includes(upper)) {
        return ddls;
      }
    }
    return undefined;
  }
}
