import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../../nodes";
import {Source} from "./source";
import {Target} from "./target";
import {FieldChain} from "./field_chain";
import {ReferenceType} from "../_reference";
import {SyntaxInput, checkSuppliedOnce, syntaxIssue} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";
import {TableAccessType, TableType} from "../../types/basic";
import {removeEscape} from "../../4_file_information/_identifier";

export class FunctionParameters {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): void {
    this.checkDuplicates(node, input);

    // EXPORTING: process sources in each FunctionExportingParameter
    for (const param of node.findAllExpressions(Expressions.FunctionExportingParameter)) {
      const s = param.findDirectExpression(Expressions.Source);
      if (s) {
        Source.runSyntax(s, input);
      }
      const s3 = param.findDirectExpression(Expressions.SimpleSource3);
      if (s3) {
        Source.runSyntax(s3, input);
      }
    }

    // IMPORTING / CHANGING / TABLES: process targets in each ParameterT,
    // only CHANGING is checked for all read-only actual parameters, eg. an importing parameter passed to TABLES is allowed
    const changingList = node.findExpressionAfterToken("CHANGING");
    const tablesList = node.findExpressionAfterToken("TABLES");
    for (const paramList of node.findDirectExpressions(Expressions.ParameterListT)) {
      const allowReadOnly = paramList === changingList ? "none" : paramList === tablesList ? "all" : "variables";
      for (const param of paramList.findDirectExpressions(Expressions.ParameterT)) {
        const t = param.findDirectExpression(Expressions.Target);
        if (t) {
          const type = Target.runSyntax(t, input, allowReadOnly);
          if (paramList === tablesList) {
            this.checkStandardTable(t, type, input);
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
        const name = p instanceof ExpressionNode ? p.findDirectExpression(Expressions.ParameterName) : undefined;
        const upper = name && removeEscape(name.concatTokens()).toUpperCase();
        checkSuppliedOnce(input, name?.getFirstToken(), upper, supplied, "Function module parameter");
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
    return removeEscape(name).toUpperCase();
  }
}
