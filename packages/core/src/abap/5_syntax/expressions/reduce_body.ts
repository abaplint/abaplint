import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {For} from "./for";
import {Source} from "./source";
import {AbstractType} from "../../types/basic/_abstract_type";
import {InlineFieldDefinition} from "./inline_field_definition";
import {UnknownType} from "../../types/basic/unknown_type";
import {ReduceNext} from "./reduce_next";
import {Let} from "./let";
import {inferredType} from "./_substring";
import {ScopeType} from "../_scope_type";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {removeEscape} from "../../4_file_information/_identifier";

export class ReduceBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType: AbstractType | undefined): AbstractType | undefined {

    if (node === undefined) {
      return;
    }

    let scoped = false;
    const letNode = node.findDirectExpression(Expressions.Let);
    if (letNode) {
      scoped = Let.runSyntax(letNode, input);
    }

    let first: AbstractType | undefined = undefined;
    for (const i of node.findDirectExpressions(Expressions.InlineFieldDefinition)) {
      if (scoped === false) {
        input.scope.push(ScopeType.Let, "LET", node.getFirstToken().getStart(), input.filename);
        scoped = true;
      }

      // with "TYPE", the variable has the declared type and not the type of the REDUCE
      let foundType: AbstractType | undefined = undefined;
      const source = i.findDirectExpression(Expressions.Source);
      if (source) {
        foundType = inferredType(Source.runSyntax(source, input, targetType), source);
      }

      const found = InlineFieldDefinition.runSyntax(i, input, foundType);
      if (found && first === undefined) {
        first = found;
      }
    }

    let forScopes = 0;
    for (const forNode of node.findDirectExpressions(Expressions.For) || []) {
      const scoped = For.runSyntax(forNode, input);
      if (scoped === true) {
        forScopes++;
      }
    }

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    for (const s of node.findDirectExpressions(Expressions.ReduceNext)) {
      ReduceNext.runSyntax(s, input);
    }

    this.checkInitAssigned(node, input);

    if (scoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    for (let i = 0; i < forScopes; i++) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    if (first) {
      return first;
    } else {
      return new UnknownType("todo, ReduceBody");
    }
  }

  // every variable and field symbol declared behind INIT must be assigned behind NEXT
  private static checkInitAssigned(node: ExpressionNode, input: SyntaxInput): void {
    const assigned = new Set<string>();
    for (const next of node.findDirectExpressions(Expressions.ReduceNext)) {
      for (const target of next.findDirectExpressions(Expressions.SimpleTarget)) {
        assigned.add(removeEscape(target.getFirstToken().getStr()).toUpperCase());
      }
    }

    for (const init of node.findDirectExpressions(Expressions.ReduceInitDefinition)) {
      const token = init.getFirstToken();
      const name = removeEscape(token.getStr());
      if (assigned.has(name.toUpperCase()) === false) {
        input.issues.push(syntaxIssue(input, token, "INIT variable " + name + " must be assigned behind NEXT"));
        return;
      }
    }
  }
}
