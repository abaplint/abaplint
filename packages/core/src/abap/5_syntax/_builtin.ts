import {TypedIdentifier, IdentifierMeta} from "../types/_typed_identifier";
import {VoidType, CharacterType, StructureType, IStructureComponent, IntegerType, NumericType, DateType, TimeType, StringType, FloatType, XStringType, TableType, AnyType, UTCLongType, CLikeType, Integer8Type, DecFloat34Type, TableKeyType, HexType, PackedType, XSequenceType, SimpleType, NumericGenericType} from "../types/basic";
import {Identifier as TokenIdentifier} from "../1_lexer/tokens";
import {Position} from "../../position";
import {AbstractType} from "../types/basic/_abstract_type";
import {cloneType} from "../types/basic/_clone_type";
import {IMethodDefinition} from "../types/_method_definition";
import {Visibility} from "../4_file_information/visibility";
import {Identifier} from "../4_file_information/_identifier";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {IMethodParameters} from "../types/_method_parameters";
import {ABAPRelease, Release, releaseAtLeast} from "../../version";
import {IRegistryLookup} from "../../_iregistry";

interface IBuiltinMethod {
  counter: number,
  mandatory?: {[key: string]: AbstractType},
  optional?: {[key: string]: AbstractType},
  release?: ABAPRelease,
  predicate?: boolean,
  numeric?: BuiltinNumericKind,
  // the parameters whose calculation type is the type of the result, undefined if the result type is fixed
  calculationArguments?: string[],
  // calculated in decimal floating point if the argument is a decimal floating point number, else the result is of type f
  decimalFloating?: boolean,
  // the floating point functions without a decimal floating point variant calculate with binary floating point
  // numbers, the rounding functions with decimal floating point numbers, one arithmetic expression cannot contain
  // both; exp, log, log10, sqrt and the functions of releases 9.15 and 9.16 have both variants and combine with either
  floatingPoint?: BuiltinFloatingPoint,
  return: AbstractType;
  cache?: BuiltInMethod | undefined;
}

// numeric functions of one argument like "abs", those with further parameters like "ipow", and the
// length functions like "strlen"
export enum BuiltinFloatingPoint {
  Binary = "binary",
  Decimal = "decimal",
}

export enum BuiltinNumericKind {
  Unary = "unary",
  Calculation = "calculation",
  Length = "length",
}

export class BuiltInMethod extends Identifier implements IMethodDefinition, IMethodParameters {
  private readonly method: IBuiltinMethod;
  private readonly row: number;

  public constructor(token: AbstractToken, filename: string, method: IBuiltinMethod, row: number) {
    super(token, filename);
    this.method = method;
    this.row = row;
  }

  /** the length functions charlen, numofchar and strlen take a character-like expression position, where a flat
   * structure with only character-like components is handled like a field of type c, unlike in string functions */
  public acceptsCharacterLikeStructure(): boolean {
    return ["CHARLEN", "NUMOFCHAR", "STRLEN"].includes(this.getName().toUpperCase());
  }

  /** the character-like arguments are string expression positions, where an enumerated value is converted to its name.
   * The functions that return a number, like strlen( ), find( ) and count( ), take only character-like operands */
  public convertsEnumerated(): boolean {
    return !(this.method.return instanceof IntegerType);
  }

  /** first release where the built-in function exists, undefined if not known */
  public getRelease(): ABAPRelease | undefined {
    return this.method.release;
  }

  public getRequiredParameters(): readonly TypedIdentifier[] {
    const ret: TypedIdentifier[] = [];
    for (const i in this.method.mandatory) {
      const id = new TokenIdentifier(new Position(this.row, 1), i);
      ret.push(new TypedIdentifier(id, BuiltIn.filename, this.method.mandatory[i]));
    }
    return ret;
  }

  public getOptional(): readonly string[] {
    throw new Error("BuiltInMethod->Method not implemented");
  }

  public getAll(): readonly TypedIdentifier[] {
    throw new Error("BuiltInMethod->getAll, Method not implemented");
  }

  public getEventName() {
    return undefined;
  }

  public getEventClass() {
    return undefined;
  }

  public getImporting(): readonly TypedIdentifier[] {
    const ret: TypedIdentifier[] = [];
    for (const i in this.method.mandatory) {
      const id = new TokenIdentifier(new Position(this.row, 1), i);
      ret.push(new TypedIdentifier(id, BuiltIn.filename, this.method.mandatory[i]));
    }
    for (const i in this.method.optional) {
      const id = new TokenIdentifier(new Position(this.row, 1), i);
      ret.push(new TypedIdentifier(id, BuiltIn.filename, this.method.optional[i]));
    }
    return ret;
  }

  public getDefaultImporting(): string | undefined {
    if (this.method.mandatory === undefined) {
      return undefined;
    }
    const keys = Object.keys(this.method.mandatory);
    if (keys.length === 1) {
      return keys[0].toUpperCase();
    }
    return undefined;
  }

  public getExporting(): readonly TypedIdentifier[] {
    return [];
  }

  public getRaising(): readonly string[] {
    return [];
  }

  public getChanging(): readonly TypedIdentifier[] {
    return [];
  }

  public getReturning(): TypedIdentifier | undefined {
    const id = new TokenIdentifier(new Position(this.row, 1), "ret");
    return new TypedIdentifier(id, BuiltIn.filename, this.method.return);
  }

  public getExceptions(): readonly string[] {
    return [];
  }

  public getVisibility(): Visibility {
    return Visibility.Public;
  }

  public isRedefinition(): boolean {
    return false;
  }

  public isAbstract(): boolean {
    return false;
  }

  public isStatic(): boolean {
    return false;
  }

  public isEventHandler(): boolean {
    return false;
  }

  public getParameters(): IMethodParameters {
    return this;
  }

  public getParameterDefault(_parameter: string) {
    return undefined;
  }
}

export class BuiltIn {
  public static readonly filename = "_builtin.prog.abap";
  private static counter = 1;
  private static readonly getCache: TypedIdentifier[] = [];
  private static typesCache: TypedIdentifier[] | undefined = undefined;
  private static extrasCacheKey: string | undefined = undefined;
  private static extrasCache: TypedIdentifier[] = [];

  // todo: "pcre" vs "regex", only one of these parameters are allowed
  // todo: "pcre", only possible from 755
  public static readonly methods: {[name: string]: IBuiltinMethod} = {
    "ABS": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      calculationArguments: ["val"],
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: IntegerType.get(),
    },

    "ACOS": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Binary,
      numeric: BuiltinNumericKind.Unary,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "ASIN": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Binary,
      numeric: BuiltinNumericKind.Unary,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "ATAN": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Binary,
      numeric: BuiltinNumericKind.Unary,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "BIT-SET": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": IntegerType.get(),
      },
      return: XStringType.get(),
      release: Release.v702,
    },

    "BINOMIAL": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Calculation,
      decimalFloating: true,
      mandatory: {
        "n": new NumericGenericType(),
        "k": new NumericGenericType(),
      },
      return: new FloatType(),
      release: Release.v915,
    },

    "BOOLC": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "BOOLX": {
      counter: BuiltIn.counter++,
      mandatory: {
        "bool": CLikeType.get(),
      },
      optional: {
        "bit": IntegerType.get(),
      },
      return: XStringType.get(),
      release: Release.v702,
    },

    "CEIL": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      calculationArguments: ["val"],
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: IntegerType.get(),
    },

    "CHAR_OFF": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
        "add": IntegerType.get(),
      },
      optional: {
        "off": IntegerType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "CHARLEN": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      return: IntegerType.get(),
    },

    "CMAX": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val1": CLikeType.get(),
        "val2": CLikeType.get(),
      },
      optional: {
        "val3": CLikeType.get(),
        "val4": CLikeType.get(),
        "val5": CLikeType.get(),
        "val6": CLikeType.get(),
        "val7": CLikeType.get(),
        "val8": CLikeType.get(),
        "val9": CLikeType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "CMIN": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val1": CLikeType.get(),
        "val2": CLikeType.get(),
      },
      optional: {
        "val3": CLikeType.get(),
        "val4": CLikeType.get(),
        "val5": CLikeType.get(),
        "val6": CLikeType.get(),
        "val7": CLikeType.get(),
        "val8": CLikeType.get(),
        "val9": CLikeType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "CONCAT_LINES_OF": {
      counter: BuiltIn.counter++,
      mandatory: {
        "table": new TableType(AnyType.get(), {withHeader: false, keyType: TableKeyType.user}),
      },
      optional: {
        "sep": CLikeType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "CONDENSE": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "del": CLikeType.get(),
        "from": CLikeType.get(),
        "to": CLikeType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "CONTAINS": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "start": CLikeType.get(),
        "end": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: new CharacterType(1),
      predicate: true,
      release: Release.v702,
    },

    "CONTAINS_ANY_NOT_OF": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "start": CLikeType.get(),
        "end": CLikeType.get(),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      predicate: true,
      return: new CharacterType(1), release: Release.v702,
    },

    "CONTAINS_ANY_OF": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "start": CLikeType.get(),
        "end": CLikeType.get(),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: new CharacterType(1),
      predicate: true,
      release: Release.v702,
    },

    "COS": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Binary,
      numeric: BuiltinNumericKind.Unary,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "COSH": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Binary,
      numeric: BuiltinNumericKind.Unary,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "COUNT": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "COUNT_ANY_NOT_OF": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "COUNT_ANY_OF": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "DBMAXLEN": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      return: IntegerType.get(),
    },

    "DISTANCE": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val1": CLikeType.get(),
        "val2": CLikeType.get(),
      },
      optional: {
        "max": IntegerType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "ERF": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "arg": new NumericGenericType(),
      },
      return: new FloatType(),
      release: Release.v916,
    },

    "ERFC": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "arg": new NumericGenericType(),
      },
      return: new FloatType(),
      release: Release.v916,
    },

    "ERFC_INV": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "arg": new NumericGenericType(),
      },
      return: new FloatType(),
      release: Release.v916,
    },

    "ERF_INV": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "arg": new NumericGenericType(),
      },
      return: new FloatType(),
      release: Release.v916,
    },

    "ESCAPE": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
        "format": SimpleType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "EXP": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "FACTORIAL": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "n": new NumericGenericType(),
      },
      return: new FloatType(),
      release: Release.v915,
    },

    "FIND": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "FIND_ANY_NOT_OF": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "FIND_ANY_OF": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "FIND_END": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "FLOOR": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      calculationArguments: ["val"],
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: IntegerType.get(),
    },

    "FRAC": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      calculationArguments: ["val"],
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: IntegerType.get(),
    },

    "FROM_MIXED": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get()},
      optional: {
        "case": CLikeType.get(),
        "sep": CLikeType.get(),
        "min": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "GAMMA": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "arg": new NumericGenericType(),
      },
      return: new FloatType(),
      release: Release.v916,
    },

    "GAMMA_LOWER": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Calculation,
      decimalFloating: true,
      mandatory: {
        "arg": new NumericGenericType(),
        "limit": new NumericGenericType(),
      },
      optional: {
        "inverse": new CharacterType(1),
        "normalized": new CharacterType(1),
      },
      return: new FloatType(),
      release: Release.v916,
    },

    "INSERT": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
        "sub": CLikeType.get(),
      },
      optional: {
        "off": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "IPOW": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Calculation,
      calculationArguments: ["base"],
      mandatory: {
        "base": new NumericGenericType(),
        "exp": new NumericGenericType(),
      },
      return: IntegerType.get(),
      release: Release.v740sp02,
    },

    "LINE_EXISTS": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": AnyType.get(),
      },
      return: new CharacterType(1),
      predicate: true,
      release: Release.v740sp02,
    },

    "LINE_INDEX": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": AnyType.get(),
      },
      return: IntegerType.get(),
      release: Release.v740sp02,
    },

    "LINES": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": new TableType(AnyType.get(), {withHeader: false, keyType: TableKeyType.user}),
      },
      return: IntegerType.get(),
    },

    "LOG": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "LOG10": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "LOG_GAMMA": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "arg": new NumericGenericType(),
      },
      return: new FloatType(),
      release: Release.v916,
    },

    "MATCH": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      }, optional: {
        "case": new CharacterType(1),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "occ": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "MATCHES": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "case": new CharacterType(1),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
      },
      return: new CharacterType(1),
      predicate: true,
      release: Release.v702,
    },

    "NMAX": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Calculation,
      calculationArguments: ["val1", "val2", "val3", "val4", "val5", "val6", "val7", "val8", "val9"],
      mandatory: {
        "val1": SimpleType.get(),
        "val2": SimpleType.get(),
      },
      optional: {
        "val3": SimpleType.get(),
        "val4": SimpleType.get(),
        "val5": SimpleType.get(),
        "val6": SimpleType.get(),
        "val7": SimpleType.get(),
        "val8": SimpleType.get(),
        "val9": SimpleType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "NMIN": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Calculation,
      calculationArguments: ["val1", "val2", "val3", "val4", "val5", "val6", "val7", "val8", "val9"],
      mandatory: {
        "val1": SimpleType.get(),
        "val2": SimpleType.get(),
      },
      optional: {
        "val3": SimpleType.get(),
        "val4": SimpleType.get(),
        "val5": SimpleType.get(),
        "val6": SimpleType.get(),
        "val7": SimpleType.get(),
        "val8": SimpleType.get(),
        "val9": SimpleType.get(),
      },
      return: IntegerType.get(),
      release: Release.v702,
    },

    "NUMOFCHAR": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Length,
      mandatory: {
        "val": CLikeType.get(),
      },
      return: IntegerType.get(),
    },

    "REPEAT": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
        "occ": SimpleType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "REPLACE": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
        "with": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "off": IntegerType.get(),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "RESCALE": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Decimal,
      numeric: BuiltinNumericKind.Calculation,
      mandatory: {
        "val": new NumericGenericType(),
      },
      // dec, prec and mode are converted to i
      optional: {
        "dec": SimpleType.get(),
        "prec": SimpleType.get(),
        "mode": SimpleType.get(),
      },
      return: new DecFloat34Type(),
      release: Release.v702,
    },

    "REVERSE": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "ROUND": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Decimal,
      numeric: BuiltinNumericKind.Calculation,
      mandatory: {
        "val": new NumericGenericType(),
      },
      // dec, prec and mode are converted to i
      optional: {
        "dec": SimpleType.get(),
        "prec": SimpleType.get(),
        "mode": SimpleType.get(),
      },
      return: new DecFloat34Type(),
      release: Release.v702,
    },

    "SEGMENT": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
        "index": IntegerType.get(),
      },
      optional: {
        "sep": CLikeType.get(),
        "space": CLikeType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "SHIFT_LEFT": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional:
      {
        "sub": CLikeType.get(),
        "places": IntegerType.get(),
        "circular": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "SHIFT_RIGHT": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "places": IntegerType.get(),
        "circular": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "SIGN": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      calculationArguments: ["val"],
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: IntegerType.get(),
    },

    "SIN": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Binary,
      numeric: BuiltinNumericKind.Unary,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "SINH": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Binary,
      numeric: BuiltinNumericKind.Unary,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "SQRT": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      decimalFloating: true,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "STRLEN": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Length,
      mandatory: {
        "val": CLikeType.get(),
      },
      return: IntegerType.get(),
    },

    "SUBSTRING": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "off": IntegerType.get(),
        "len": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "SUBSTRING_AFTER": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "SUBSTRING_BEFORE": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "SUBSTRING_FROM": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "SUBSTRING_TO": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional: {
        "sub": CLikeType.get(),
        "regex": CLikeType.get(),
        "pcre": CLikeType.get(),
        "case": new CharacterType(1),
        "len": IntegerType.get(),
        "occ": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "TAN": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Binary,
      numeric: BuiltinNumericKind.Unary,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "TANH": {
      counter: BuiltIn.counter++,
      floatingPoint: BuiltinFloatingPoint.Binary,
      numeric: BuiltinNumericKind.Unary,
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: new FloatType(),
    },

    "TO_LOWER": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "TO_MIXED": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      optional:
      {
        "case": CLikeType.get(),
        "sep": CLikeType.get(),
        "min": IntegerType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "TO_UPPER": {
      counter: BuiltIn.counter++,
      mandatory: {"val": CLikeType.get()},
      return: StringType.get(),
      release: Release.v702,
    },

    "TRANSLATE": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
        "from": CLikeType.get(),
        "to": CLikeType.get(),
      },
      return: StringType.get(),
      release: Release.v702,
    },

    "TRUNC": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Unary,
      calculationArguments: ["val"],
      mandatory: {
        "val": new NumericGenericType(),
      },
      return: IntegerType.get(),
    },

    "UTCLONG_ADD": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": new UTCLongType(),
      },
      optional: {
        "days": IntegerType.get(),
        "hours": IntegerType.get(),
        "minutes": new Integer8Type(),
        "seconds": new DecFloat34Type(),
      },
      return: new UTCLongType(),
      release: Release.v754,
    },

    "UTCLONG_CURRENT": {
      counter: BuiltIn.counter++,
      return: new UTCLongType(),
      release: Release.v754,
    },

    "UTCLONG_DIFF": {
      counter: BuiltIn.counter++,
      mandatory: {
        "high": new UTCLongType(),
        "low": new UTCLongType(),
      },
      return: new DecFloat34Type(),
      release: Release.v754,
    },

    "XSDBOOL": {
      counter: BuiltIn.counter++,
      mandatory: {
        "val": CLikeType.get(),
      },
      return: new CharacterType(1),
      release: Release.v740sp08,
    },

    "XSTRLEN": {
      counter: BuiltIn.counter++,
      numeric: BuiltinNumericKind.Length,
      mandatory: {
        "val": new XSequenceType(),
      },
      return: IntegerType.get(),
    },
  };

  private row = 1;
  private readonly reg: IRegistryLookup;
  private static readonly syCache = new WeakMap<IRegistryLookup, TypedIdentifier[]>();

  /** reg: the components of sy are named with the data elements of SYST that the registry has */
  public constructor(reg: IRegistryLookup) {
    this.reg = reg;
  }

  private static buildDefinition(method: IBuiltinMethod, name: string): IMethodDefinition {
    if (method.cache) {
      return method.cache;
    }

    const token = new TokenIdentifier(new Position(1, 1), name);
    const result = new BuiltInMethod(token, BuiltIn.filename, method, method.counter);
    method.cache = result;
    return result;
  }

  public static searchBuiltin(name: string | undefined): IMethodDefinition | undefined {
    if (name === undefined) {
      return undefined;
    }

    const def = BuiltIn.methods[name.toUpperCase()];
    if (def === undefined) {
      return undefined;
    }

    return this.buildDefinition(def, name);
  }

  // functions called with exactly one unnamed argument, all others take named arguments like "val"
  private static readonly unnamedArgument = new Set([
    "ABS", "ACOS", "ASIN", "ATAN", "BOOLC", "CEIL", "CHARLEN", "COS", "COSH", "DBMAXLEN", "ERF", "ERFC", "ERFC_INV",
    "ERF_INV", "EXP", "FACTORIAL", "FLOOR", "FRAC", "GAMMA", "LINES", "LOG", "LOG10", "LOG_GAMMA", "NUMOFCHAR", "SIGN", "SIN", "SINH", "SQRT", "STRLEN", "TAN", "TANH",
    "TRUNC", "XSTRLEN"]);

  public static hasUnnamedArgument(name: string | undefined): boolean {
    if (name === undefined) {
      return false;
    }
    return BuiltIn.unnamedArgument.has(name.toUpperCase());
  }

  /** true if the built-in function has an optional parameter of this name, eg. "regex" */
  public static hasOptionalParameter(name: string | undefined, parameter: string): boolean {
    if (name === undefined) {
      return false;
    }
    return BuiltIn.methods[name.toUpperCase()]?.optional?.[parameter.toLowerCase()] !== undefined;
  }

  /** the parameters which give the result type of a function, undefined if the result type is fixed */
  public static getCalculationArguments(name: string | undefined): readonly string[] | undefined {
    if (name === undefined) {
      return undefined;
    }
    return BuiltIn.methods[name.toUpperCase()]?.calculationArguments?.map(n => n.toUpperCase());
  }

  /** the type of the result if it is a string or an i whatever the arguments are, else undefined, e.g. for "abs" */
  public static fixedResultType(name: string): StringType | IntegerType | undefined {
    const def = BuiltIn.methods[name.toUpperCase()];
    if (def === undefined || def.calculationArguments !== undefined) {
      return undefined;
    }
    return def.return instanceof StringType || def.return instanceof IntegerType ? def.return : undefined;
  }

  /** the result is a decimal floating point number if the argument is one, else of type f */
  public static isDecimalFloatingFunction(name: string | undefined): boolean {
    return name !== undefined && BuiltIn.methods[name.toUpperCase()]?.decimalFloating === true;
  }

  /** binary for the floating point functions like "sin", decimal for the rounding functions, else undefined */
  public static floatingPoint(name: string | undefined): BuiltinFloatingPoint | undefined {
    return name === undefined ? undefined : BuiltIn.methods[name.toUpperCase()]?.floatingPoint;
  }

  public static isPredicate(name: string | undefined): boolean | undefined {
    if (name === undefined) {
      return undefined;
    }

    const def = BuiltIn.methods[name.toUpperCase()];
    if (def === undefined) {
      return undefined;
    }

    return def.predicate;
  }

  // the kind of numeric function, undefined for other functions and for functions not available in the release
  public static numericKind(name: string | undefined, release: ABAPRelease): BuiltinNumericKind | undefined {
    if (name === undefined) {
      return undefined;
    }

    const def = BuiltIn.methods[name.toUpperCase()];
    if (def === undefined || (def.release !== undefined && releaseAtLeast(release, def.release) === false)) {
      return undefined;
    }

    return def.numeric;
  }

  public getTypes(): TypedIdentifier[] {
    // the identifiers are identical for every object, share them to reduce memory usage
    const sy = this.getSY();
    if (BuiltIn.typesCache === undefined) {
      const ret: TypedIdentifier[] = [];

      {
        const id = new TokenIdentifier(new Position(1, 1), "abap_bool");
        ret.push(new TypedIdentifier(id, BuiltIn.filename, new CharacterType(1, {qualifiedName: "ABAP_BOOL", ddicName: "ABAP_BOOL"})));
      }

      {
        const id = new TokenIdentifier(new Position(1, 1), "cursor");
        ret.push(new TypedIdentifier(id, BuiltIn.filename, IntegerType.get({qualifiedName: "CURSOR", ddicName: "CURSOR"})));
      }

      BuiltIn.typesCache = ret;
    }

    return [...sy, ...BuiltIn.typesCache];
  }

  public get(extras: string[]): TypedIdentifier[] {
    const ret: TypedIdentifier[] = [...this.getSY()];

    if (BuiltIn.getCache.length === 0) {
      BuiltIn.getCache.push(this.buildVariable("screen"));

      BuiltIn.getCache.push(this.buildConstant("%_ENDIAN"));
      BuiltIn.getCache.push(this.buildConstant("%_CHARSIZE"));

      BuiltIn.getCache.push(this.buildConstant("%_BACKSPACE", new CharacterType(1), "\b"));
      BuiltIn.getCache.push(this.buildConstant("%_CR_LF", new CharacterType(2), "\r\n"));
      BuiltIn.getCache.push(this.buildConstant("%_FORMFEED", new CharacterType(1), "\f"));
      BuiltIn.getCache.push(this.buildConstant("%_HORIZONTAL_TAB", new CharacterType(1), "\t"));
      BuiltIn.getCache.push(this.buildConstant("%_MAXCHAR", new CharacterType(1), Buffer.from("FDFF", "hex").toString()));
      BuiltIn.getCache.push(this.buildConstant("%_MINCHAR", new CharacterType(1), Buffer.from("0000", "hex").toString()));
      BuiltIn.getCache.push(this.buildConstant("%_NEWLINE", new CharacterType(1), "\n"));
      BuiltIn.getCache.push(this.buildConstant("%_VERTICAL_TAB", new CharacterType(1), "\v"));

      BuiltIn.getCache.push(this.buildConstant("abap_false", new CharacterType(1, {qualifiedName: "ABAP_BOOL", ddicName: "ABAP_BOOL"}), "' '"));
      BuiltIn.getCache.push(this.buildConstant("abap_true", new CharacterType(1, {qualifiedName: "ABAP_BOOL", ddicName: "ABAP_BOOL"}), "'X'"));
      BuiltIn.getCache.push(this.buildConstant("abap_undefined", new CharacterType(1, {qualifiedName: "ABAP_BOOL", ddicName: "ABAP_BOOL"}), "'-'"));
      BuiltIn.getCache.push(this.buildConstant("abap_off", new CharacterType(1, {qualifiedName: "ABAP_BOOL", ddicName: "ABAP_BOOL"}), "' '"));
      BuiltIn.getCache.push(this.buildConstant("abap_on", new CharacterType(1, {qualifiedName: "ABAP_BOOL", ddicName: "ABAP_BOOL"}), "'X'"));

      BuiltIn.getCache.push(this.buildConstant("col_background", new CharacterType(1), "'0'"));
      BuiltIn.getCache.push(this.buildConstant("col_heading", new CharacterType(1), "'1'"));
      BuiltIn.getCache.push(this.buildConstant("col_key", new CharacterType(1), "'4'"));
      BuiltIn.getCache.push(this.buildConstant("col_negative", new CharacterType(1), "'6'"));
      BuiltIn.getCache.push(this.buildConstant("col_group", new CharacterType(1), "'7'"));
      BuiltIn.getCache.push(this.buildConstant("col_normal", new CharacterType(1), "'2'"));
      BuiltIn.getCache.push(this.buildConstant("col_positive", new CharacterType(1), "'5'"));
      BuiltIn.getCache.push(this.buildConstant("col_total", new CharacterType(1), "'3'"));

      BuiltIn.getCache.push(this.buildConstant("space", new CharacterType(1, {derivedFromConstant: true}), "' '"));
    }

    ret.push(...BuiltIn.getCache);

    // the extras are identical for every object, share them to reduce memory usage
    const key = extras.join("|");
    if (key !== BuiltIn.extrasCacheKey) {
      BuiltIn.extrasCacheKey = key;
      BuiltIn.extrasCache = [];
      for (const e of extras) {
        const id = new TokenIdentifier(new Position(this.row++, 1), e);
        BuiltIn.extrasCache.push(new TypedIdentifier(id, BuiltIn.filename, VoidType.get(e), [IdentifierMeta.ReadOnly, IdentifierMeta.BuiltIn], "'?'"));
      }
    }
    ret.push(...BuiltIn.extrasCache);

    return ret;
  }

  /////////////////////////////

  private buildVariable(name: string) {
    const id = new TokenIdentifier(new Position(this.row++, 1), name);
    return new TypedIdentifier(id, BuiltIn.filename, VoidType.get(name), [IdentifierMeta.BuiltIn]);
  }

  // sy is shared by the objects of a registry to reduce memory usage,
  // assumes the SYST_ data elements in the registry do not change
  private getSY(): TypedIdentifier[] {
    let sy = BuiltIn.syCache.get(this.reg);
    if (sy === undefined) {
      sy = this.buildSY();
      BuiltIn.syCache.set(this.reg, sy);
    }
    return sy;
  }

  // the component is typed with its data element if the registry has it, TVAR0..9 and MSGV1..4 share one
  private systComponent(name: string, type: AbstractType): IStructureComponent {
    const dataElement = "SYST_" + name.replace(/^(tvar|msgv)[0-9]$/, "$1").toUpperCase();
    if (this.reg.getObject("DTEL", dataElement) === undefined) {
      return {name, type};
    }
    return {name, type: cloneType(type, dataElement, dataElement)};
  }

  private buildSY(): TypedIdentifier[] {
    const components: IStructureComponent[] = [];
    // NOTE: fields must be in correct sequence for the syntax check
    components.push(this.systComponent("index", IntegerType.get()));
    components.push(this.systComponent("pagno", IntegerType.get()));
    components.push(this.systComponent("tabix", IntegerType.get()));
    components.push(this.systComponent("tfill", IntegerType.get()));
    components.push(this.systComponent("tlopc", IntegerType.get()));
    components.push(this.systComponent("tmaxl", IntegerType.get()));
    components.push(this.systComponent("toccu", IntegerType.get()));
    components.push(this.systComponent("ttabc", IntegerType.get()));
    components.push(this.systComponent("tstis", IntegerType.get()));
    components.push(this.systComponent("ttabi", IntegerType.get()));
    components.push(this.systComponent("dbcnt", IntegerType.get()));
    components.push(this.systComponent("fdpos", IntegerType.get()));
    components.push(this.systComponent("colno", IntegerType.get()));
    components.push(this.systComponent("linct", IntegerType.get()));
    components.push(this.systComponent("linno", IntegerType.get()));
    components.push(this.systComponent("linsz", IntegerType.get()));
    components.push(this.systComponent("pagct", IntegerType.get()));
    components.push(this.systComponent("macol", IntegerType.get()));
    components.push(this.systComponent("marow", IntegerType.get()));
    components.push(this.systComponent("tleng", IntegerType.get()));
    components.push(this.systComponent("sfoff", IntegerType.get()));
    components.push(this.systComponent("willi", IntegerType.get()));
    components.push(this.systComponent("lilli", IntegerType.get()));
    components.push(this.systComponent("subrc", IntegerType.get()));
    components.push(this.systComponent("fleng", IntegerType.get()));
    components.push(this.systComponent("cucol", IntegerType.get()));
    components.push(this.systComponent("curow", IntegerType.get()));
    components.push(this.systComponent("lsind", IntegerType.get()));
    components.push(this.systComponent("listi", IntegerType.get()));
    components.push(this.systComponent("stepl", IntegerType.get()));
    components.push(this.systComponent("tpagi", IntegerType.get()));
    components.push(this.systComponent("winx1", IntegerType.get()));
    components.push(this.systComponent("winy1", IntegerType.get()));
    components.push(this.systComponent("winx2", IntegerType.get()));
    components.push(this.systComponent("winy2", IntegerType.get()));
    components.push(this.systComponent("winco", IntegerType.get()));
    components.push(this.systComponent("winro", IntegerType.get()));
    components.push(this.systComponent("windi", IntegerType.get()));
    components.push(this.systComponent("srows", IntegerType.get()));
    components.push(this.systComponent("scols", IntegerType.get()));
    components.push(this.systComponent("loopc", IntegerType.get()));
    components.push(this.systComponent("folen", IntegerType.get()));
    components.push(this.systComponent("fodec", IntegerType.get()));
    components.push(this.systComponent("tzone", IntegerType.get()));
    components.push(this.systComponent("dayst", new CharacterType(1)));
    components.push(this.systComponent("ftype", new CharacterType(1)));
    components.push(this.systComponent("appli", new HexType(2)));
    components.push(this.systComponent("fdayw", AnyType.get()));
    components.push(this.systComponent("ccurs", new PackedType(5, 0)));
    components.push(this.systComponent("ccurt", new PackedType(5, 0)));
    components.push(this.systComponent("debug", new CharacterType(1)));
    components.push(this.systComponent("ctype", new CharacterType(1)));
    components.push(this.systComponent("input", new CharacterType(1, {qualifiedName: "sy-input"})));
    components.push(this.systComponent("langu", new CharacterType(1, {qualifiedName: "sy-langu", conversionExit: "ISOLA"})));
    components.push(this.systComponent("modno", IntegerType.get()));
    components.push(this.systComponent("batch", new CharacterType(1, {qualifiedName: "sy-batch"})));
    components.push(this.systComponent("binpt", new CharacterType(1, {qualifiedName: "sy-binpt"})));
    components.push(this.systComponent("calld", new CharacterType(1, {qualifiedName: "sy-calld"})));
    components.push(this.systComponent("dynnr", new CharacterType(4, {qualifiedName: "sy-dynnr"})));
    components.push(this.systComponent("dyngr", new CharacterType(4, {qualifiedName: "sy-dyngr"})));
    components.push(this.systComponent("newpa", new CharacterType(1)));
    components.push(this.systComponent("pri40", new CharacterType(1)));
    components.push(this.systComponent("rstrt", new CharacterType(1)));
    components.push(this.systComponent("wtitl", new CharacterType(1, {qualifiedName: "sy-wtitl"})));
    components.push(this.systComponent("cpage", IntegerType.get()));
    components.push(this.systComponent("dbnam", new CharacterType(20, {qualifiedName: "sy-dbnam"})));
    components.push(this.systComponent("mandt", new CharacterType(3, {qualifiedName: "sy-mandt"})));
    components.push(this.systComponent("prefx", new CharacterType(3)));
    components.push(this.systComponent("fmkey", new CharacterType(3)));
    components.push(this.systComponent("pexpi", new NumericType(1)));
    components.push(this.systComponent("prini", new NumericType(1)));
    components.push(this.systComponent("primm", new CharacterType(1)));
    components.push(this.systComponent("prrel", new CharacterType(1)));
    components.push(this.systComponent("playo", new CharacterType(5)));
    components.push(this.systComponent("prbig", new CharacterType(1)));
    components.push(this.systComponent("playp", new CharacterType(1)));
    components.push(this.systComponent("prnew", new CharacterType(1)));
    components.push(this.systComponent("prlog", new CharacterType(1)));
    components.push(this.systComponent("pdest", new CharacterType(4, {qualifiedName: "sy-pdest"})));
    components.push(this.systComponent("plist", new CharacterType(12)));
    components.push(this.systComponent("pauth", new NumericType(2)));
    components.push(this.systComponent("prdsn", new CharacterType(6)));
    components.push(this.systComponent("pnwpa", new CharacterType(1)));
    components.push(this.systComponent("callr", new CharacterType(8, {qualifiedName: "sy-callr"})));
    components.push(this.systComponent("repi2", new CharacterType(40)));
    components.push(this.systComponent("rtitl", new CharacterType(70)));
    components.push(this.systComponent("prrec", new CharacterType(12)));
    components.push(this.systComponent("prtxt", new CharacterType(68)));
    components.push(this.systComponent("prabt", new CharacterType(12)));
    components.push(this.systComponent("lpass", new CharacterType(4)));
    components.push(this.systComponent("nrpag", new CharacterType(1)));
    components.push(this.systComponent("paart", new CharacterType(16)));
    components.push(this.systComponent("prcop", new NumericType(3)));
    components.push(this.systComponent("batzs", new CharacterType(1)));
    components.push(this.systComponent("bspld", new CharacterType(1)));
    components.push(this.systComponent("brep4", new CharacterType(4)));
    components.push(this.systComponent("batzo", new CharacterType(1)));
    components.push(this.systComponent("batzd", new CharacterType(1)));
    components.push(this.systComponent("batzw", new CharacterType(1)));
    components.push(this.systComponent("batzm", new CharacterType(1)));
    components.push(this.systComponent("ctabl", new CharacterType(4)));
    components.push(this.systComponent("dbsys", new CharacterType(10, {qualifiedName: "sy-dbsys"})));
    components.push(this.systComponent("dcsys", new CharacterType(4)));
    components.push(this.systComponent("macdb", new CharacterType(4)));
    components.push(this.systComponent("sysid", new CharacterType(8, {qualifiedName: "sy-sysid"})));
    components.push(this.systComponent("opsys", new CharacterType(10, {qualifiedName: "sy-opsys"})));
    components.push(this.systComponent("pfkey", new CharacterType(20, {qualifiedName: "sy-pfkey"})));
    components.push(this.systComponent("saprl", new CharacterType(4, {qualifiedName: "sy-saprl"})));
    components.push(this.systComponent("tcode", new CharacterType(20, {qualifiedName: "sy-tcode"})));
    components.push(this.systComponent("ucomm", new CharacterType(70, {qualifiedName: "sy-ucomm"})));
    components.push(this.systComponent("cfwae", new CharacterType(5)));
    components.push(this.systComponent("chwae", new CharacterType(5)));
    components.push(this.systComponent("spono", new CharacterType(10, {qualifiedName: "sy-spono"})));
    components.push(this.systComponent("sponr", new NumericType(10)));
    components.push(this.systComponent("waers", new CharacterType(5)));
    components.push(this.systComponent("cdate", new DateType()));
    components.push(this.systComponent("datum", new DateType()));
    components.push(this.systComponent("slset", new CharacterType(14, {qualifiedName: "sy-slset"})));
    components.push(this.systComponent("subty", new HexType(1)));
    components.push(this.systComponent("subcs", new CharacterType(1)));
    components.push(this.systComponent("group", new CharacterType(1)));
    components.push(this.systComponent("ffile", new CharacterType(8)));
    components.push(this.systComponent("uzeit", new TimeType()));
    components.push(this.systComponent("dsnam", new CharacterType(8)));
    components.push(this.systComponent("tabid", new CharacterType(8)));
    components.push(this.systComponent("tfdsn", new CharacterType(8)));
    components.push(this.systComponent("uname", new CharacterType(12, {qualifiedName: "sy-uname"})));
    components.push(this.systComponent("lstat", new CharacterType(16)));
    components.push(this.systComponent("abcde", new CharacterType(26, {qualifiedName: "sy-abcde"})));
    components.push(this.systComponent("marky", new CharacterType(1)));
    components.push(this.systComponent("sfnam", new CharacterType(30)));
    components.push(this.systComponent("tname", new CharacterType(30)));
    components.push(this.systComponent("msgli", new CharacterType(60, {qualifiedName: "sy-msgli"})));
    components.push(this.systComponent("title", new CharacterType(70, {qualifiedName: "sy-title"})));
    components.push(this.systComponent("entry", new CharacterType(72)));
    components.push(this.systComponent("lisel", new CharacterType(255, {qualifiedName: "sy-lisel"})));
    components.push(this.systComponent("uline", new CharacterType(255, {qualifiedName: "sy-uline"})));
    components.push(this.systComponent("xcode", new CharacterType(70)));
    components.push(this.systComponent("cprog", new CharacterType(40, {qualifiedName: "sy-cprog"})));
    components.push(this.systComponent("xprog", new CharacterType(40)));
    components.push(this.systComponent("xform", new CharacterType(30)));
    components.push(this.systComponent("ldbpg", new CharacterType(40, {qualifiedName: "sy-ldbpg"})));
    components.push(this.systComponent("tvar0", new CharacterType(20, {qualifiedName: "sy-tvar0"})));
    components.push(this.systComponent("tvar1", new CharacterType(20, {qualifiedName: "sy-tvar1"})));
    components.push(this.systComponent("tvar2", new CharacterType(20, {qualifiedName: "sy-tvar2"})));
    components.push(this.systComponent("tvar3", new CharacterType(20, {qualifiedName: "sy-tvar3"})));
    components.push(this.systComponent("tvar4", new CharacterType(20, {qualifiedName: "sy-tvar4"})));
    components.push(this.systComponent("tvar5", new CharacterType(20, {qualifiedName: "sy-tvar5"})));
    components.push(this.systComponent("tvar6", new CharacterType(20, {qualifiedName: "sy-tvar6"})));
    components.push(this.systComponent("tvar7", new CharacterType(20, {qualifiedName: "sy-tvar7"})));
    components.push(this.systComponent("tvar8", new CharacterType(20, {qualifiedName: "sy-tvar8"})));
    components.push(this.systComponent("tvar9", new CharacterType(20, {qualifiedName: "sy-tvar9"})));
    components.push(this.systComponent("msgid", new CharacterType(20, {qualifiedName: "sy-msgid"})));
    components.push(this.systComponent("msgty", new CharacterType(1, {qualifiedName: "sy-msgty"})));
    components.push(this.systComponent("msgno", new NumericType(3, "sy-msgno")));
    components.push(this.systComponent("msgv1", new CharacterType(50, {qualifiedName: "sy-msgv1"})));
    components.push(this.systComponent("msgv2", new CharacterType(50, {qualifiedName: "sy-msgv2"})));
    components.push(this.systComponent("msgv3", new CharacterType(50, {qualifiedName: "sy-msgv3"})));
    components.push(this.systComponent("msgv4", new CharacterType(50, {qualifiedName: "sy-msgv4"})));
    components.push(this.systComponent("oncom", new CharacterType(1)));
    components.push(this.systComponent("vline", new CharacterType(1, {qualifiedName: "sy-vline"})));
    components.push(this.systComponent("winsl", new CharacterType(79)));
    components.push(this.systComponent("staco", IntegerType.get()));
    components.push(this.systComponent("staro", IntegerType.get()));
    components.push(this.systComponent("datar", new CharacterType(1, {qualifiedName: "sy-datar"})));
    components.push(this.systComponent("host", new CharacterType(32, {qualifiedName: "sy-host"})));
    components.push(this.systComponent("locdb", new CharacterType(1)));
    components.push(this.systComponent("locop", new CharacterType(1)));
    components.push(this.systComponent("datlo", new DateType()));
    components.push(this.systComponent("timlo", new TimeType()));
    components.push(this.systComponent("zonlo", new CharacterType(6, {qualifiedName: "sy-zonlo"})));

    const type = new StructureType(components);

    const id1 = new TokenIdentifier(new Position(this.row++, 1), "sy");
    const sy = new TypedIdentifier(id1, BuiltIn.filename, type, [IdentifierMeta.ReadOnly, IdentifierMeta.BuiltIn]);

    const id2 = new TokenIdentifier(new Position(this.row++, 1), "syst");
    const syst = new TypedIdentifier(id2, BuiltIn.filename, type, [IdentifierMeta.ReadOnly, IdentifierMeta.BuiltIn]);

    // https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abennews-610-system.html
    const id3 = new TokenIdentifier(new Position(this.row++, 1), "sy-repid");
    const syrepid = new TypedIdentifier(id3, BuiltIn.filename, new CharacterType(40, {qualifiedName: "sy-repid"}), [IdentifierMeta.ReadOnly, IdentifierMeta.BuiltIn]);
    const id4 = new TokenIdentifier(new Position(this.row++, 1), "syst-repid");
    const systrepid = new TypedIdentifier(id4, BuiltIn.filename, new CharacterType(40, {qualifiedName: "syst-repid"}), [IdentifierMeta.ReadOnly, IdentifierMeta.BuiltIn]);

    return [sy, syst, syrepid, systrepid];
  }

  private buildConstant(name: string, type?: AbstractType, value?: string): TypedIdentifier {
    const id = new TokenIdentifier(new Position(this.row++, 1), name);
    if (type === undefined) {
      type = VoidType.get(name);
    }
    if (value === undefined) {
      value = "'?'";
    }
    return new TypedIdentifier(id, BuiltIn.filename, type, [IdentifierMeta.ReadOnly, IdentifierMeta.BuiltIn], value);
  }

}
