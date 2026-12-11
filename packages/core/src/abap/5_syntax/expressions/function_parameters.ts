import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../../nodes";
import {Source} from "./source";
import {Target} from "./target";
import {FieldChain} from "./field_chain";
import {ReferenceType} from "../_reference";
import {SyntaxInput, checkSuppliedOnce, syntaxIssue} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";
import {StructureType, TableAccessType, TableType, UnknownType, VoidType} from "../../types/basic";
import {FunctionModuleDefinition, FunctionModuleParameterDirection} from "../../types";
import {TypeUtils} from "../_type_utils";

export class FunctionParameters {
  /** module: the called function module, if known, its typed parameters are checked against the actual parameters */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, module?: FunctionModuleDefinition): void {
    this.checkDuplicates(node, input);

    // EXPORTING: process sources in each FunctionExportingParameter
    for (const param of node.findAllExpressions(Expressions.FunctionExportingParameter)) {
      const s = param.findDirectExpression(Expressions.Source) || param.findDirectExpression(Expressions.SimpleSource3);
      if (s) {
        const type = Source.runSyntax(s, input);
        const formal = this.formalType(param, FunctionModuleParameterDirection.importing, module, input);
        // a reference actual is not checked: the definition does not tell TYPE REF TO apart from TYPE
        if (formal && TypeUtils.isReference(type) === false
            && new TypeUtils(input.scope).isAssignableStrict(type, formal, s) === false) {
          this.reportNotCompatible(param, s, input);
        }
      }
    }

    // IMPORTING / CHANGING / TABLES: process targets in each ParameterT,
    // only CHANGING is checked for read-only actual parameters, eg. an importing parameter passed to TABLES is allowed
    const importingList = node.findExpressionAfterToken("IMPORTING");
    const changingList = node.findExpressionAfterToken("CHANGING");
    const tablesList = node.findExpressionAfterToken("TABLES");
    for (const paramList of node.findDirectExpressions(Expressions.ParameterListT)) {
      for (const param of paramList.findDirectExpressions(Expressions.ParameterT)) {
        const t = param.findDirectExpression(Expressions.Target);
        if (t) {
          const type = Target.runSyntax(t, input, paramList !== changingList);
          if (paramList === tablesList) {
            this.checkStandardTable(t, type, input);
            continue;
          }
          // IMPORTING receives an EXPORTING parameter of the function module, CHANGING a CHANGING one
          const direction = paramList === importingList
            ? FunctionModuleParameterDirection.exporting
            : FunctionModuleParameterDirection.changing;
          const formal = this.formalType(param, direction, module, input);
          if (formal && TypeUtils.isReference(type) === false
              && new TypeUtils(input.scope).isAssignableStrict(formal, type) === false) {
            this.reportNotCompatible(param, t, input);
          }
        }
      }
    }

    // EXCEPTIONS: process field chains and optional MESSAGE targets
    for (const exc of node.findAllExpressions(Expressions.ParameterException)) {
      for (const s of exc.findDirectExpressions(Expressions.SimpleFieldChain)) {
        FieldChain.runSyntax(s, input, ReferenceType.DataReadReference);
      }
      const t = exc.findDirectExpression(Expressions.Target);
      if (t) {
        Target.runSyntax(t, input);
      }
    }
  }

  /** the type of a formal parameter of the function module, if it is typed with a data element,
   *  structure, table type or table field of the registry, or with a complete built-in type.
   *  Anything else is not checked: a generic typing, a type from the function group, a type pool,
   *  a class or a void object */
  private static formalType(param: ExpressionNode, direction: FunctionModuleParameterDirection,
                            module: FunctionModuleDefinition | undefined, input: SyntaxInput): AbstractType | undefined {
    const name = param.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase();
    const typeName = module?.getParameters().find(p => p.direction === direction && p.name.toUpperCase() === name)?.type?.toUpperCase();
    if (typeName === undefined) {
      return undefined;
    }

    const ddic = input.scope.getDDIC();
    let found = ddic.lookupNoVoid(typeName)?.type;
    if (found === undefined && typeName.includes("-")) {
      const [table, field] = typeName.split("-");
      const structure = ddic.lookupNoVoid(table)?.type;
      if (structure instanceof StructureType) {
        found = structure.getComponentByName(field);
      }
    } else if (found === undefined && ["C", "N", "X", "P"].includes(typeName) === false) {
      // c, n, x and p without a length are generic in a function module signature
      found = ddic.lookupBuiltinType(typeName);
    }

    if (found === undefined || found.isGeneric() || found.containsVoid()
        || found instanceof UnknownType || found instanceof VoidType) {
      return undefined;
    }
    return found;
  }

  private static reportNotCompatible(param: ExpressionNode, actual: ExpressionNode, input: SyntaxInput): void {
    const name = param.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase();
    const message = "Function module parameter type not compatible, " + name;
    input.issues.push(syntaxIssue(input, actual.getFirstToken(), message));
  }

  /** a TABLES parameter takes a standard table only, also in a dynamic call: a sorted or hashed
   *  table, or one typed generically as INDEX TABLE or ANY TABLE, is refused */
  private static checkStandardTable(target: ExpressionNode, type: AbstractType | undefined, input: SyntaxInput): void {
    if (!(type instanceof TableType)) {
      return;
    }
    const access = type.getAccessType();
    if (access === TableAccessType.sorted
        || access === TableAccessType.hashed
        || access === TableAccessType.index
        || access === TableAccessType.any) {
      const message = "\"" + target.concatTokens() + "\" is not a standard table, TABLES parameters take standard tables only";
      input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
    }
  }

  /** a parameter or exception name given twice within the same section, EXPORTING, IMPORTING, TABLES, CHANGING or EXCEPTIONS */
  private static checkDuplicates(node: ExpressionNode, input: SyntaxInput): void {
    const sections: ExpressionNode[] = [];
    const exporting = node.findDirectExpression(Expressions.FunctionExporting);
    if (exporting) {
      sections.push(exporting);
    }
    sections.push(...node.findDirectExpressions(Expressions.ParameterListT));
    for (const section of sections) {
      const supplied = new Set<string>();
      for (const p of section.getChildren()) {
        const token = p instanceof ExpressionNode ? p.findDirectExpression(Expressions.ParameterName)?.getFirstToken() : undefined;
        checkSuppliedOnce(input, token, token?.getStr().toUpperCase(), supplied, "Function module parameter");
      }
    }

    const exceptions = node.findDirectExpression(Expressions.ParameterListExceptions);
    const supplied = new Set<string>();
    for (const e of exceptions?.findDirectExpressions(Expressions.ParameterException) || []) {
      checkSuppliedOnce(input, e.getFirstToken(), this.exceptionName(e), supplied, "Exception");
    }
  }

  private static exceptionName(node: ExpressionNode): string {
    let name = "";
    for (const c of node.getChildren()) {
      if (c instanceof TokenNode && c.getFirstToken().getStr() === "=") {
        break;
      }
      name += c.concatTokens();
    }
    return name.toUpperCase();
  }
}
