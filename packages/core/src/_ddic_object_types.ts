/** object types resolved DDIC types are built from, adding, removing or changing one sets the objects built with a
 * lookup of it dirty */
export const DDIC_TYPE_SOURCES = ["TABL", "VIEW", "TTYP", "DTEL", "DOMA", "DDLS", "DRTY"] as const;

/** object types resolved DDIC types refer to by name, eg. a data element "REF TO" a class, only adding or removing one
 * sets them dirty */
export const DDIC_TYPE_REFERENCED = ["CLAS", "INTF"] as const;

/** lookups find a CDS view also by its SQL view name and its definition name */
export const DDLS_BY_NAME = "DDLS_BY_NAME";

/** every object type DDIC types are resolved from, DDIC reads the registry with these only, see DDICTypeContext */
export type DDICObjectType = typeof DDIC_TYPE_SOURCES[number] | typeof DDIC_TYPE_REFERENCED[number];
