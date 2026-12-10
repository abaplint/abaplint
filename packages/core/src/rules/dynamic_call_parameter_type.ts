import {Issue} from "../issue";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ABAPObject} from "../objects/_abap_object";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";

export class DynamicCallParameterTypeConf extends BasicRuleConfig {
}

export class DynamicCallParameterType implements IRule {
  private conf = new DynamicCallParameterTypeConf();
  private reg: IRegistry;

  public getMetadata(): IRuleMetadata {
    return {
      key: "dynamic_call_parameter_type",
      title: "Dynamic call parameter type",
      shortDescription: `Checks the actual parameters of a dynamic method call whose class and method are named by literals`,
      extendedInformation: `A dynamic method call does not convert its actual parameters: a parameter that is not type compatible
raises CX_SY_DYN_CALL_ILLEGAL_TYPE at runtime, a parameter name the method does not have
CX_SY_DYN_CALL_PARAM_NOT_FOUND. The syntax check cannot see it, so the call fails only when it runs, and
such calls usually sit in a TRY ... CATCH cx_root.

When the class and the method are named by a character literal, a string literal or a constant, and
both are known, the actual parameters are checked as for a static call of the method:
CALL METHOD ('CLASS')=>('METHOD'), CALL METHOD zcl_class=>('METHOD'), CALL METHOD ref->('METHOD'),
CALL METHOD ('METHOD') in the class itself.

Not checked: a name in a variable, a class or method that is not known, PARAMETER-TABLE,
a literal as actual parameter, and an actual parameter whose type is not known.`,
      tags: [RuleTag.SingleFile],
      badExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING iv_text TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_text TYPE c LENGTH 10.
  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = lv_text.`,
      goodExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING iv_text TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_text TYPE string.
  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = lv_text.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: DynamicCallParameterTypeConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry): IRule {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): Issue[] {
    if (!(obj instanceof ABAPObject)) {
      return [];
    }

    // the findings are collected by the syntax check, see statements/call.ts
    const syntax = new SyntaxLogic(this.reg, obj).run();
    if (syntax.issues.length > 0) {
      return [];
    }
    return this.traverse(syntax.spaghetti.getTop());
  }

  private traverse(node: ISpaghettiScopeNode): Issue[] {
    const ret: Issue[] = [];

    for (const r of node.getData().dynamicCallParameter) {
      const file = this.reg.getFileByName(node.getIdentifier().filename);
      if (file === undefined) {
        continue;
      }
      ret.push(Issue.atToken(file, r.token, r.message, this.getMetadata().key, this.getConfig().severity));
    }

    for (const c of node.getChildren()) {
      ret.push(...this.traverse(c));
    }

    return ret;
  }

}
