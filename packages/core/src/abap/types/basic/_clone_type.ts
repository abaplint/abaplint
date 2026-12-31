import {AbstractType} from "./_abstract_type";
import {CharacterType} from "./character_type";
import {DateType} from "./date_type";
import {DecFloat16Type} from "./decfloat16_type";
import {DecFloat34Type} from "./decfloat34_type";
import {FloatingPointType} from "./floating_point_type";
import {FloatType} from "./float_type";
import {HexType} from "./hex_type";
import {Integer8Type} from "./integer8_type";
import {IntegerType} from "./integer_type";
import {NumericType} from "./numeric_type";
import {PackedType} from "./packed_type";
import {StringType} from "./string_type";
import {StructureType} from "./structure_type";
import {TableType} from "./table_type";
import {TimeType} from "./time_type";
import {UTCLongType} from "./utc_long_type";
import {XStringType} from "./xstring_type";

/** the type as a new type named qualifiedName, eg. by TYPES or by a CDS simple type, ddicName if it is a DDIC type */
export function cloneType(type: AbstractType, qualifiedName?: string, ddicName?: string): AbstractType {
  // nested types(containing "-") will inherit the qualified names if possible
  // todo, this needs to be extended to all AbstractTypes
  if (!qualifiedName || qualifiedName.includes("-") === true) {
    return type;
  }
  // TYPES creates a new type, it is no longer the DDIC type
  const data = {...type.getAbstractTypeData(), qualifiedName, ddicName};
  if (type instanceof CharacterType) {
    type = new CharacterType(type.getLength(), data);
  } else if (type instanceof IntegerType) {
    type = IntegerType.get(data, type.getBytes());
  } else if (type instanceof StringType) {
    type = StringType.get(data);
  } else if (type instanceof XStringType) {
    type = XStringType.get(data);
  } else if (type instanceof Integer8Type) {
    type = new Integer8Type(data);
  } else if (type instanceof NumericType) {
    type = new NumericType(type.getLength(), data);
  } else if (type instanceof HexType) {
    type = new HexType(type.getLength(), data);
  } else if (type instanceof FloatingPointType) {
    type = new FloatingPointType(type.getLength(), data);
  } else if (type instanceof FloatType) {
    type = new FloatType(data);
  } else if (type instanceof DateType) {
    type = new DateType(data);
  } else if (type instanceof TimeType) {
    type = new TimeType(data);
  } else if (type instanceof PackedType) {
    type = new PackedType(type.getLength(), type.getDecimals(), data);
  } else if (type instanceof DecFloat16Type) {
    type = new DecFloat16Type(data);
  } else if (type instanceof DecFloat34Type) {
    type = new DecFloat34Type(data);
  } else if (type instanceof UTCLongType) {
    type = new UTCLongType(data);
  } else if (type instanceof StructureType) {
    type = new StructureType(type.getComponents().slice(), qualifiedName, undefined, type.getDescription());
  } else if (type instanceof TableType) {
    type = new TableType(type.getRowType(), type.getOptions(), qualifiedName, type.getDescription());
  }
  return type;
}
