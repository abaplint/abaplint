import {AbstractType} from "../abap/types/basic/_abstract_type";
import {UnknownType} from "../abap/types/basic";
import {DDIC} from "../ddic";
import {resolveCDSType} from "./_cds_types";

type SessionValue = {
  /** value of the annotation @Environment.systemField */
  systemField?: string,
  /** $session.name, type as a CDS type */
  variable?: {name: string, type: string},
};

/** in ABAP SQL a parameter annotated with a system field is passed the value of the session variable,
 * #SYSTEM_TIME has no session variable, application session variables have no system field */
const SESSION_VALUES: readonly SessionValue[] = [
  {systemField: "#CLIENT", variable: {name: "CLIENT", type: "abap.clnt"}},
  {systemField: "#SYSTEM_DATE", variable: {name: "SYSTEM_DATE", type: "abap.dats"}},
  {systemField: "#SYSTEM_TIME"},
  {systemField: "#SYSTEM_LANGUAGE", variable: {name: "SYSTEM_LANGUAGE", type: "abap.lang"}},
  {systemField: "#USER", variable: {name: "USER", type: "abap.char(12)"}},
  {systemField: "#USER_DATE", variable: {name: "USER_DATE", type: "abap.dats"}},
  {systemField: "#USER_TIMEZONE", variable: {name: "USER_TIMEZONE", type: "abap.char(6)"}},
  {variable: {name: "BS_INSTANCE_ID", type: "abap.sstring"}},
  {variable: {name: "BS_ZONE_ID", type: "abap.sstring"}},
];

/** a known value of @Environment.systemField, upper case, eg. "#CLIENT" */
export function isSystemField(value: string): boolean {
  return SESSION_VALUES.some(v => v.systemField === value);
}

/** the type of "$session.name", names are not case sensitive */
export function sessionVariableType(ddic: DDIC, name: string, infoText: string): AbstractType {
  const variable = SESSION_VALUES.find(v => v.variable?.name === name.toUpperCase())?.variable;
  if (variable === undefined) {
    return new UnknownType("CDS session variable " + name + " not found, " + infoText);
  }
  return resolveCDSType(ddic, variable.type, infoText).type;
}
