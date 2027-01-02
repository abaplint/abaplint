import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {SyntaxInput} from "./_syntax_input";
import {BuiltIn} from "./_builtin";
import {ObjectOriented} from "./_object_oriented";
import {AbstractType} from "../types/basic/_abstract_type";
import {TypeUtils} from "./_type_utils";
import {removeEscape} from "../4_file_information/_identifier";

export class BuiltInCall {

  // the call of a built-in function that starts a method call chain, not hidden by a method of the same name
  public static fromChain(chain: ExpressionNode | undefined, input: SyntaxInput): ExpressionNode | undefined {
    if (chain === undefined || !(chain.get() instanceof Expressions.MethodCallChain)) {
      return undefined;
    }
    const call = chain.getChildren()[0];
    if (!(call instanceof ExpressionNode) || !(call.get() instanceof Expressions.MethodCall)) {
      return undefined;
    }
    const name = this.callName(call);
    // upper case, the definition is cached with the name it is first searched with
    if (name === undefined || BuiltIn.searchBuiltin(name.toUpperCase()) === undefined) {
      return undefined;
    }
    const enclosing = input.scope.findClassDefinition(input.scope.getEnclosingClassName());
    if (enclosing !== undefined && new ObjectOriented(input.scope).searchMethodName(enclosing, name).method !== undefined) {
      return undefined;
    }
    return call;
  }

  // the call of a built-in function when the source is exactly that one call
  public static fromSource(source: ExpressionNode | undefined, input: SyntaxInput): ExpressionNode | undefined {
    const chain = source?.getChildren();
    if (chain?.length !== 1 || !(chain[0] instanceof ExpressionNode) || chain[0].getChildren().length !== 1) {
      return undefined;
    }
    return this.fromChain(chain[0], input);
  }

  public static callName(call: ExpressionNode): string | undefined {
    return call.findDirectExpression(Expressions.MethodName)?.concatTokens().replace(/^!/, "");
  }

  // the name of the built-in function when the source is exactly one call of it
  public static nameOfSource(source: ExpressionNode | undefined, input: SyntaxInput): string | undefined {
    const call = this.fromSource(source, input);
    return call === undefined ? undefined : this.callName(call);
  }

  public static returnType(call: ExpressionNode): AbstractType | undefined {
    // upper case, the definition is cached with the name it is first searched with
    return BuiltIn.searchBuiltin(this.callName(call)?.toUpperCase())?.getParameters().getReturning()?.getType();
  }

  public static isNumeric(call: ExpressionNode): boolean {
    return TypeUtils.isNumeric(this.returnType(call));
  }

  // the argument without a parameter name, "abs( i )"
  public static unnamedArgument(call: ExpressionNode): ExpressionNode | undefined {
    return call.findDirectExpression(Expressions.MethodCallParam)?.findDirectExpression(Expressions.Source);
  }

  // all arguments, the name is undefined for an argument without a parameter name
  public static callArguments(call: ExpressionNode): {name: string | undefined, source: ExpressionNode}[] {
    const unnamed = this.unnamedArgument(call);
    if (unnamed !== undefined) {
      return [{name: undefined, source: unnamed}];
    }
    const ret: {name: string | undefined, source: ExpressionNode}[] = [];
    const list = call.findDirectExpression(Expressions.MethodCallParam)?.findDirectExpression(Expressions.ParameterListS);
    for (const p of list?.findDirectExpressions(Expressions.ParameterS) || []) {
      const source = p.findDirectExpression(Expressions.Source);
      if (source !== undefined) {
        const name = p.findDirectExpression(Expressions.ParameterName)?.concatTokens();
        ret.push({name: name && removeEscape(name), source});
      }
    }
    return ret;
  }

  // the call has a single argument, without a parameter name, that is a data object and not an expression
  public static hasDataObjectArgument(call: ExpressionNode): boolean {
    return this.isDataObject(this.unnamedArgument(call));
  }

  // the source is a data object and not an expression
  public static isDataObject(argument: ExpressionNode | undefined): boolean {
    const children = argument?.getChildren() || [];
    // a literal or a text symbol, text-001
    if (children.length === 1
        && (children[0].get() instanceof Expressions.Constant || children[0].get() instanceof Expressions.TextElement)) {
      return true;
    }
    // a field, a component, an offset/length or a dereference, r->*
    return children.length > 0
      && children[0].get() instanceof Expressions.FieldChain
      && children.every(c => c.get() instanceof Expressions.FieldChain || c.get() instanceof Expressions.Dereference)
      && argument?.findFirstExpression(Expressions.TableExpression) === undefined;
  }

}
