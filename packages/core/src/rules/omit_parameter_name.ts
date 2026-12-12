import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IRegistry} from "../_iregistry";
import * as Expressions from "../abap/2_statements/expressions";
import {IObject} from "../objects/_iobject";
import {ABAPObject} from "../objects/_abap_object";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ISpaghettiScope, ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {MethodDefinition} from "../abap/types/method_definition";
import {EditHelper} from "../edit_helper";
import {BuiltInMethod} from "../abap/5_syntax/_builtin";
import {IMethodParameters} from "../abap/types/_method_parameters";
import {IMethodDefinition} from "../abap/types/_method_definition";
import {ClassDefinition} from "../abap/types/class_definition";
import {IClassDefinition} from "../abap/types/_class_definition";
import {ExpressionNode} from "../abap/nodes";
import {ABAPFile} from "../abap/abap_file";

export class OmitParameterNameConf extends BasicRuleConfig {
}

export class OmitParameterName implements IRule {
  private reg: IRegistry;
  private conf = new OmitParameterNameConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "omit_parameter_name",
      title: "Omit parameter name",
      shortDescription: `Omit the parameter name in single parameter calls`,
      extendedInformation: `
https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#omit-the-parameter-name-in-single-parameter-calls

EXPORTING must already be omitted for this rule to take effect, https://rules.abaplint.org/exporting/`,
      tags: [RuleTag.Styleguide, RuleTag.Quickfix],
      badExample: `method( param = 2 ).`,
      goodExample: `method( 2 ).`,
    };
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: OmitParameterNameConf) {
    this.conf = conf;
  }

  public run(obj: IObject): Issue[] {
    const issues: Issue[] = [];
    if (!(obj instanceof ABAPObject) || obj.getType() === "INTF") {
      return [];
    }

    const spaghetti = new SyntaxLogic(this.reg, obj).run().spaghetti;

    for (const file of obj.getABAPFiles()) {
      const stru = file.getStructure();
      if (stru === undefined) {
        continue;
      }

      for (const c of stru.findAllExpressions(Expressions.NewObject)) {
        const parameters = c.findDirectExpression(Expressions.ParameterListS)?.findDirectExpressions(Expressions.ParameterS) || [];
        if (parameters.length !== 1) {
          continue;
        }
        const name = c.findDirectExpression(Expressions.TypeNameOrInfer);
        if (name === undefined) {
          continue;
        }

        const ref = this.findConstructorReference(name.getFirstToken(), spaghetti, file.getFilename());
        if (ref === undefined) {
          continue;
        }

        const issue = this.check(parameters[0], ref, name.getFirstToken(), file);
        if (issue) {
          issues.push(issue);
        }
      }

      for (const c of stru.findAllExpressions(Expressions.MethodCall)) {
        if (c.findFirstExpression(Expressions.MethodParameters)) {
          continue;
        }
        // hmm, this will break for nested method calls?
        const parameters = c.findAllExpressions(Expressions.ParameterS);
        if (parameters.length > 1 || parameters.length === 0) {
          continue;
        }
        const name = c.findDirectExpression(Expressions.MethodName);
        if (name === undefined) {
          continue;
        }
        const param = c.findDirectExpression(Expressions.MethodCallParam);
        if (param === undefined) {
          continue;
        }

        const ref = this.findMethodReference(name.getFirstToken(), spaghetti, file.getFilename());
        if (ref === undefined) {
          continue;
        }

        const issue = this.check(parameters[0], ref, name.getFirstToken(), file);
        if (issue) {
          issues.push(issue);
        }
      }
    }

    return issues;
  }

///////////////////

  private check(parameter: ExpressionNode, ref: IMethodParameters, nameToken: AbstractToken, file: ABAPFile): Issue | undefined {
    const i = ref.getDefaultImporting();
    if (i === undefined) {
      return undefined;
    }
    const p = parameter.findDirectExpression(Expressions.ParameterName)?.getFirstToken();

    if (p?.getStr().toUpperCase() !== i.toUpperCase()) {
      return undefined;
    }

    const message = "Omit default parameter name \"" + i + "\"";
    const end = parameter.findDirectExpression(Expressions.Source)?.getFirstToken().getStart();
    if (end) {
      const fix = EditHelper.deleteRange(file, p.getStart(), end);
      return Issue.atRange(file, p.getStart(), end, message, this.getMetadata().key, this.getConfig().severity, fix);
    } else {
      return Issue.atToken(file, nameToken, message, this.getMetadata().key, this.getConfig().severity);
    }
  }

  private findConstructorReference(token: AbstractToken, spaghetti: ISpaghettiScope, filename: string): undefined | IMethodParameters {
    const scope = spaghetti.lookupPosition(token.getStart(), filename);
    if (scope === undefined) {
      return undefined;
    }

    for (const r of scope.getData().references) {
      if (r.referenceType === ReferenceType.ConstructorReference
          && r.position.getStart().equals(token.getStart())
          && r.resolved instanceof ClassDefinition) {
        return this.findConstructor(r.resolved, scope)?.getParameters();
      }
    }

    return undefined;
  }

  private findConstructor(def: IClassDefinition, scope: ISpaghettiScopeNode): IMethodDefinition | undefined {
    const method = def.getMethodDefinitions().getByName("CONSTRUCTOR");
    if (method) {
      return method;
    }

    const sup = def.getSuperClass();
    if (sup === undefined) {
      return undefined;
    }
    const superDefinition = scope.findClassDefinition(sup);
    return superDefinition ? this.findConstructor(superDefinition, scope) : undefined;
  }

  private findMethodReference(token: AbstractToken, spaghetti: ISpaghettiScope, filename: string): undefined | IMethodParameters {
    const scope = spaghetti.lookupPosition(token.getStart(), filename);
    if (scope === undefined) {
      return undefined;
    }

    for (const r of scope.getData().references) {
      if (r.referenceType !== ReferenceType.MethodReference
          && r.referenceType !== ReferenceType.BuiltinMethodReference) {
        continue;
      } else if (r.position.getStart().equals(token.getStart())) {
        if (r.resolved instanceof BuiltInMethod) {
          return r.resolved;
        } else if (r.resolved instanceof MethodDefinition) {
          return r.resolved.getParameters();
        }
      }
    }

    return undefined;
  }

}