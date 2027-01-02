import {ExpressionNode, TokenNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {AbstractType} from "../../types/basic/_abstract_type";
import {VoidType, ObjectReferenceType, DecFloat16Type, DecFloat34Type} from "../../types/basic";
import {FieldChain} from "./field_chain";
import {INode} from "../../nodes/_inode";
import {ObjectOriented} from "../_object_oriented";
import {NewObject} from "./new_object";
import {Cast} from "./cast";
import {BuiltIn, BuiltInMethod} from "../_builtin";
import {MethodCallParam} from "./method_call_param";
import {IReferenceExtras, ReferenceType} from "../_reference";
import {ComponentName} from "./component_name";
import {AttributeName} from "./attribute_name";
import {Dereference} from "./dereference";
import {TableExpression} from "./table_expression";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue, dataObjectBeforeStaticArrow} from "../_syntax_input";
import {checkBinaryFloatingArgument} from "./_check_binary_floating_argument";
import {checkBuiltinParentheses} from "./_check_builtin_parentheses";
import {checkLineIndexArgument} from "./_check_line_index_argument";
import {builtinReleaseMessage} from "./_builtin_release";
import {Source} from "./source";
import {ClassDefinition} from "../../types";
import {removeEscape} from "../../4_file_information/_identifier";

export class MethodCallChain {
  public static runSyntax(
    node: ExpressionNode,
    input: SyntaxInput,
    targetType?: AbstractType): AbstractType | undefined {

    const helper = new ObjectOriented(input.scope);
    const children = node.getChildren();

    const first = children[0];
    if (first === undefined) {
      const message = "MethodCallChain, first child expected";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }

    // the field chain is followed by "->", eg. "itab[ 1 ]-ref->meth( )"
    if (first instanceof ExpressionNode
        && first.get() instanceof Expressions.FieldChain
        && first.findDirectExpression(Expressions.TableExpression) !== undefined
        && TableExpression.checkArrowAfter(input, children[1].getFirstToken())) {
      return VoidType.get(CheckSyntaxKey);
    }

    let currentIndex = 1;
    let context: AbstractType | undefined = this.findTop(first, input, targetType);
    if (first.get() instanceof Expressions.MethodCall) {
      currentIndex--;
    }

    let previous: ExpressionNode | TokenNode | undefined = undefined;
    while (currentIndex <= children.length) {
      const current = children[currentIndex];
      if (current === undefined) {
        break;
      }
      currentIndex++;

      if (current instanceof ExpressionNode && current.get() instanceof Expressions.MethodCall) {
        // for built-in methods set className to undefined
        const className = context instanceof ObjectReferenceType ? context.getIdentifierName() : undefined;
        const methodToken = current.findDirectExpression(Expressions.MethodName)?.getFirstToken();
        const methodName = methodToken?.getStr().replace(/^!/, "");
        const def = input.scope.findObjectDefinition(className);
        const isSuper = current === children[2]
          && first.get() instanceof Expressions.FieldChain
          && first.concatTokens().toUpperCase() === "SUPER";
        const superMessage = isSuper ? helper.checkSuperCall(def, methodName) : undefined;
        if (superMessage !== undefined) {
          input.issues.push(syntaxIssue(input, methodToken!, superMessage));
          return VoidType.get(CheckSyntaxKey);
        }
        // eslint-disable-next-line prefer-const
        let {method, def: foundDef} = helper.searchMethodName(def, methodName);
        if (method === undefined && current === first) {
          method = BuiltIn.searchBuiltin(methodName?.toUpperCase());
          const builtinMessage = builtinReleaseMessage(method, methodName, input);
          if (builtinMessage !== undefined) {
            input.issues.push(syntaxIssue(input, methodToken!, builtinMessage));
            return VoidType.get(CheckSyntaxKey);
          }
          if (method) {
            input.scope.addReference(methodToken, method, ReferenceType.BuiltinMethodReference, input.filename);
          }
        } else {
          if (previous && previous.getFirstToken().getStr() === "=>" && method?.isStatic() === false) {
            const message = "Method \"" + methodName + "\" not static";
            input.issues.push(syntaxIssue(input, methodToken!, message));
            return VoidType.get(CheckSyntaxKey);
          }
          if (current === first && method?.isStatic() === false && input.scope.isInStaticMethod() === true) {
            const message = "Method \"" + methodName + "\" not static";
            input.issues.push(syntaxIssue(input, methodToken!, message));
            return VoidType.get(CheckSyntaxKey);
          }
          let notVisible = method
            ? helper.memberNotVisible(method.getVisibility(), def, foundDef, input.scope.getEnclosingClassName())
            : undefined;
          if (notVisible === undefined && method && methodName && !(foundDef instanceof ClassDefinition)) {
            notVisible = helper.aliasNotVisible(def, methodName, input.scope.getEnclosingClassName());
          }
          if (notVisible !== undefined) {
            const message = `Method "${methodName}" is ${notVisible} and cannot be accessed`;
            input.issues.push(syntaxIssue(input, methodToken!, message));
            return VoidType.get(CheckSyntaxKey);
          }
          const specialMessage = isSuper ? undefined : helper.checkSpecialTestMethodCall(method, foundDef);
          if (specialMessage !== undefined) {
            input.issues.push(syntaxIssue(input, methodToken!, specialMessage));
            return VoidType.get(CheckSyntaxKey);
          }
          const voidedName = context instanceof VoidType ? context.getVoided() : undefined;
          const extra = helper.methodReferenceExtras(foundDef, className || voidedName);
          input.scope.addReference(methodToken, method, ReferenceType.MethodReference, input.filename, extra);
        }
        if (methodName?.includes("~")) {
          const name = methodName.split("~")[0];
          const idef = input.scope.findInterfaceDefinition(name);
          if (idef) {
            input.scope.addReference(methodToken, idef, ReferenceType.ObjectOrientedReference, input.filename);
          }
        }

        if (method === undefined && methodName?.toUpperCase() === "CONSTRUCTOR") {
          context = undefined; // todo, this is a workaround, constructors always exists
        } else if (method === undefined && !(context instanceof VoidType)) {
          const message = "Method \"" + methodName + "\" not found, methodCallChain";
          input.issues.push(syntaxIssue(input, methodToken!, message));
          return VoidType.get(CheckSyntaxKey);
        } else if (method) {
          const ret = method.getParameters().getReturning()?.getType();
          context = ret;
        }

        const param = current.findDirectExpression(Expressions.MethodCallParam);
        if (param && method) {
          const namedTypes = new Map<string, AbstractType>();
          const argumentType = MethodCallParam.runSyntax(param, input, method, namedTypes);
          if (method instanceof BuiltInMethod) {
            checkBuiltinParentheses(current, method, input);
            if (checkBinaryFloatingArgument(current, argumentType, method, input)) {
              return VoidType.get(CheckSyntaxKey);
            }
            const names = BuiltIn.getCalculationArguments(methodName);
            if (names !== undefined) {
              const types = argumentType !== undefined ? [argumentType]
                : names.map(n => namedTypes.get(n)).filter(t => t !== undefined);
              context = Source.functionCalculationType(types) || context;
            } else if (BuiltIn.isDecimalFloatingFunction(methodName)) {
              const types = argumentType !== undefined ? [argumentType] : [...namedTypes.values()];
              const type = types.length > 0 ? Source.functionCalculationType(types) : undefined;
              if (type instanceof DecFloat16Type || type instanceof DecFloat34Type) {
                context = type;
              }
            }
            checkLineIndexArgument(current, method, input);
          }
        } else if (param && context instanceof VoidType) {
          MethodCallParam.runSyntax(param, input, context);
        }
      } else if (current instanceof ExpressionNode && current.get() instanceof Expressions.ComponentName) {
        context = ComponentName.runSyntax(context, current, input);
      } else if (current instanceof ExpressionNode && current.get() instanceof Expressions.Dereference) {
        if (current === children[1] && first.get() instanceof Expressions.NewObject) {
          const message = "NEW cannot be dereferenced directly";
          input.issues.push(syntaxIssue(input, current.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
        context = Dereference.runSyntax(current, context, input);
      } else if (current instanceof ExpressionNode && current.get() instanceof Expressions.AttributeName) {
        context = AttributeName.runSyntax(context, current, input, ReferenceType.DataReadReference);
      }

      previous = current;
    }

    return context;
  }

//////////////////////////////////////

  private static findTop(first: INode, input: SyntaxInput, targetType: AbstractType | undefined): AbstractType | undefined {
    if (first.get() instanceof Expressions.ClassName) {
      const token = first.getFirstToken();
      const className = removeEscape(token.getStr());
      const classDefinition = input.scope.findObjectDefinition(className);
      if (classDefinition === undefined && dataObjectBeforeStaticArrow(input, token)) {
        return VoidType.get(CheckSyntaxKey);
      } else if (classDefinition === undefined && input.scope.getDDIC().inErrorNamespace(className) === false) {
        const extra: IReferenceExtras = {ooName: className, ooType: "Void"};
        input.scope.addReference(token, undefined, ReferenceType.ObjectOrientedVoidReference, input.filename, extra);
        return VoidType.get(className);
      } else if (classDefinition === undefined) {
        const message = "Class " + className + " not found";
        input.issues.push(syntaxIssue(input, first.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
      input.scope.addReference(first.getFirstToken(), classDefinition, ReferenceType.ObjectOrientedReference, input.filename);
      return new ObjectReferenceType(classDefinition);
    } else if (first instanceof ExpressionNode && first.get() instanceof Expressions.FieldChain) {
      return FieldChain.runSyntax(first, input, ReferenceType.DataReadReference);
    } else if (first instanceof ExpressionNode && first.get() instanceof Expressions.NewObject) {
      return NewObject.runSyntax(first, input, targetType);
    } else if (first instanceof ExpressionNode && first.get() instanceof Expressions.Cast) {
      return Cast.runSyntax(first, input, targetType);
    } else {
      const meType = input.scope.findVariable("me")?.getType();
      if (meType) {
        return meType;
      }
    }
    return undefined;
  }
}
