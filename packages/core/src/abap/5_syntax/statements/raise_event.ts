import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, checkSuppliedOnce, syntaxIssue} from "../_syntax_input";
import {ObjectOriented} from "../_object_oriented";
import {IEventDefinition} from "../../types/_event_definition";
import {isSourceCompatible} from "../_substring_parameter";
import {IClassDefinition} from "../../types/_class_definition";
import {superClassChain} from "../_super_classes";
import {removeEscape} from "../../4_file_information/_identifier";

export class RaiseEvent implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
// todo: only possible in classes

    const f = node.findDirectExpression(Expressions.EventName);
    const eventName = f && removeEscape(f.concatTokens());
    if (f && eventName?.includes("~")) {
      const name = eventName.split("~")[0];
      const idef = input.scope.findInterfaceDefinition(name);
      if (idef) {
        input.scope.addReference(f.getFirstToken(), idef, ReferenceType.ObjectOrientedReference, input.filename);
      }
    }

    const classDefinition = input.scope.findClassDefinition(input.scope.getEnclosingClassName());
    const event = new ObjectOriented(input.scope).searchEvent(classDefinition, eventName);

    if (event === undefined && classDefinition !== undefined && eventName !== undefined
        && this.isResolvable(classDefinition, eventName, input)) {
      const message = `Event "${eventName}" not found`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    const parameterList = node.findDirectExpression(Expressions.ParameterListS);
    if (event === undefined || parameterList === undefined) {
      for (const s of node.findAllExpressions(Expressions.Source)) {
        Source.runSyntax(s, input);
      }
      return;
    }

    this.checkParameters(parameterList, event, input, node);
  }

  // only report missing events when the lookup cannot have failed due to unknown/void interfaces
  private isResolvable(def: IClassDefinition, eventName: string, input: SyntaxInput): boolean {
    if (eventName.includes("~")) {
      return input.scope.findInterfaceDefinition(eventName.split("~")[0]) !== undefined;
    }

    const upper = eventName.toUpperCase();
    const chain = superClassChain(def, input.scope);
    const classes = [def, ...chain.supers.map(s => s.definition)];
    if (classes.some(c => c?.getAliases().some(a => a.getName().toUpperCase() === upper))) {
      return false;
    }
    return chain.complete;
  }

  // the EXPORTING parameters are passed by value, the actual parameter must be compatible with the typing
  private checkParameters(parameterList: ExpressionNode, event: IEventDefinition, input: SyntaxInput, node: StatementNode) {
    const supplied = new Set<string>();
    for (const p of parameterList.findDirectExpressions(Expressions.ParameterS)) {
      const parameterName = p.findDirectExpression(Expressions.ParameterName);
      const name = parameterName && removeEscape(parameterName.concatTokens()).toUpperCase();
      const source = p.findDirectExpression(Expressions.Source);
      if (name === undefined || source === undefined) {
        continue;
      }
      checkSuppliedOnce(input, parameterName?.getFirstToken(), name, supplied, "Event parameter");

      const parameter = event.getParameters().find(e => e.getName().toUpperCase() === name);
      const sourceType = Source.runSyntax(source, {...input, actualParameter: source}, parameter?.getType());
      if (parameter === undefined) {
        const message = `Event parameter "${name}" does not exist`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      } else if (sourceType !== undefined
          && isSourceCompatible(source, sourceType, parameter.getType(), input) === false) {
        const message = `"${source.concatTokens().toUpperCase()}" is not type-compatible with formal parameter "${name}"`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }
  }
}
