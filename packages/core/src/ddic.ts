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
import {ObjectReferenceType} from "./abap/types/basic";
import {View} from "./objects/view";
import {CDSType, DataDefinition} from "./objects";
import {IObject} from "./objects/_iobject";
import {ABAPRelease, Release, releaseAtLeast} from "./version";
import {getDDICTypeCache, IDDICLookupState} from "./ddic_type_cache";

export interface ILookupResult {
  type: AbstractType;
  object?: IObject;
}

export class DDIC implements IDDICLookupState {
  private readonly reg: IRegistry;
  private resolved = true;
  private voided = false;
  private readonly foundObjects = new Set<IObject>();

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  /** false if a lookup found nothing in the error namespace, or found an object whose type has such a lookup */
  public isResolved(): boolean {
    return this.resolved;
  }

  /** true if a lookup found nothing outside the error namespace, or found an object whose type has such a lookup */
  public isVoided(): boolean {
    return this.voided;
  }

  /** the objects found by the lookups of this instance */
  public listFoundObjects(): IObject[] {
    return Array.from(this.foundObjects);
  }

  private found<T extends IObject>(object: T, type: AbstractType): {type: AbstractType, object: T} {
    this.foundObjects.add(object);
    const cache = getDDICTypeCache(object);
    if (cache?.isResolved() === false) {
      this.resolved = false;
    }
    if (cache?.isVoided() === true) {
      this.voided = true;
    }
    return {type, object};
  }

  private notFound(name: string, text: string): AbstractType {
    if (this.reg.inErrorNamespace(name)) {
      this.resolved = false;
      return new Types.UnknownType(text);
    } else {
      this.voided = true;
      return Types.VoidType.get(name);
    }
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
        return new Types.DateType({qualifiedName: qualifiedName || name});
      case "T":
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
    const clas = this.reg.getObject("CLAS", name);
    const globalClas = clas?.getIdentifier();
    if (clas && globalClas) {
      return this.found(clas, new ObjectReferenceType(globalClas, {qualifiedName: name, RTTIName: "\\CLASS=" + name}));
    }
    const intf = this.reg.getObject("INTF", name);
    const globalIntf = intf?.getIdentifier();
    if (intf && globalIntf) {
      return this.found(intf, new ObjectReferenceType(globalIntf, {qualifiedName: name, RTTIName: "\\INTERFACE=" + name}));
    }
    return {type: this.notFound(name, name)};
  }

  public lookupNoVoid(name: string): ILookupResult | undefined {
    const foundTABL = this.reg.getObject("TABL", name) as Table | undefined;
    if (foundTABL) {
      return this.found(foundTABL, foundTABL.parseType(this.reg));
    }

    const foundVIEW = this.reg.getObject("VIEW", name) as Table | undefined;
    if (foundVIEW) {
      return this.found(foundVIEW, foundVIEW.parseType(this.reg));
    }

    const foundTTYP = this.reg.getObject("TTYP", name) as TableType | undefined;
    if (foundTTYP) {
      return this.found(foundTTYP, foundTTYP.parseType(this.reg));
    }

    const foundDTEL = this.reg.getObject("DTEL", name) as DataElement | undefined;
    if (foundDTEL) {
      return this.found(foundDTEL, foundDTEL.parseType(this.reg));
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
    const found = this.reg.getObject("DRTY", name) as CDSType | undefined;
    if (found) {
      return this.found(found, found.parseType(this.reg));
    }
    return undefined;
  }

  public lookupDDLS(name?: string) {
    if (name === undefined) {
      return undefined;
    }

    const upper = name.toUpperCase();
    for (const obj of this.reg.getObjectsByType("DDLS")) {
      const ddls = obj as DataDefinition;
      if (ddls.getSQLViewName() === upper || ddls.getDefinitionName()?.toUpperCase() === upper) {
        return this.found(ddls, ddls.parseType(this.reg));
      }
    }

    return undefined;
  }

  /** lookup with voiding and unknown types */
  public lookup(name: string): ILookupResult {
    const found = this.lookupNoVoid(name);
    if (found) {
      return found;
    }

    return {type: this.notFound(name, name + " not found, lookup")};
  }

  public lookupDomain(name: string, dataElement?: string, description?: string): ILookupResult {
    const found = this.reg.getObject("DOMA", name) as Domain | undefined;
    if (found) {
      return this.found(found, found.parseDomainType(this.reg, dataElement, description));
    }
    return {type: this.notFound(name, name + ", lookupDomain"), object: undefined};
  }

  public lookupDataElement(name: string | undefined): ILookupResult {
    if (name === undefined) {
      return {type: new Types.UnknownType("undefined, lookupDataElement")};
    }
    const found = this.reg.getObject("DTEL", name) as DataElement | undefined;
    if (found) {
      return this.found(found, found.parseType(this.reg));
    }
    return {type: this.notFound(name, name + " not found, lookupDataElement")};
  }

  public lookupTableOrView(name: string | undefined): ILookupResult {
    if (name === undefined) {
      return {type: new Types.UnknownType("undefined, lookupTableOrView")};
    }
    const foundTABL = this.reg.getObject("TABL", name) as Table | undefined;
    if (foundTABL) {
      return this.found(foundTABL, foundTABL.parseType(this.reg));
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
    const foundTABL = this.reg.getObject("TABL", name) as Table | undefined;
    if (foundTABL) {
      return foundTABL;
    }
    const foundVIEW = this.reg.getObject("VIEW", name) as View | undefined;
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
    const found = this.reg.getObject("TABL", name) as Table | undefined;
    if (found) {
      return this.found(found, found.parseType(this.reg)).type;
    }
    return this.notFound(name, name + " not found, lookupTable");
  }

  private lookupView(name: string | undefined): ILookupResult {
    if (name === undefined) {
      return {type: new Types.UnknownType("undefined, lookupView")};
    }
    const found = this.reg.getObject("VIEW", name) as Table | undefined;
    if (found) {
      return this.found(found, found.parseType(this.reg));
    }
    return {type: this.notFound(name, name + " not found, lookupView")};
  }

  public lookupTableType(name: string | undefined): ILookupResult {
    if (name === undefined) {
      return {type: new Types.UnknownType("undefined, lookupTableType")};
    }
    const found = this.reg.getObject("TTYP", name) as TableType | undefined;
    if (found) {
      return this.found(found, found.parseType(this.reg));
    }
    return {type: this.notFound(name, name + " not found, lookupTableType")};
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

}
