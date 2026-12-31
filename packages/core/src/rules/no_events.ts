import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";

export class NoEventsConf extends BasicRuleConfig {
}

export class NoEvents extends ABAPRule {
  private conf = new NoEventsConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "no_events",
      title: "No events",
      shortDescription: `Reports the definition and raising of events, call a method of an interface instead`,
      extendedInformation: `RAISE EVENT does not show who is called, or in which order. An object can hold references typed with an
interface instead, and call their method.

Reported:
- EVENTS and CLASS-EVENTS, in classes and interfaces
- RAISE EVENT, also for events that are defined in a superclass or an interface

Not reported: SET HANDLER and methods defined with FOR EVENT, as these are needed to handle the events of a framework, eg. SALV,
and RAISE ENTITY EVENT.`,
      tags: [RuleTag.SingleFile],
      badExample: `CLASS lcl_model DEFINITION.
  PUBLIC SECTION.
    EVENTS changed.
    METHODS change.
ENDCLASS.

CLASS lcl_model IMPLEMENTATION.
  METHOD change.
    RAISE EVENT changed.
  ENDMETHOD.
ENDCLASS.`,
      goodExample: `INTERFACE lif_listener.
  METHODS on_changed.
ENDINTERFACE.

CLASS lcl_model DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING listener TYPE REF TO lif_listener.
    METHODS change.
  PRIVATE SECTION.
    DATA listener TYPE REF TO lif_listener.
ENDCLASS.

CLASS lcl_model IMPLEMENTATION.
  METHOD constructor.
    me->listener = listener.
  ENDMETHOD.

  METHOD change.
    listener->on_changed( ).
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: NoEventsConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): readonly Issue[] {
    const issues: Issue[] = [];
    for (const statement of file.getStatements()) {
      const get = statement.get();
      let action: string;
      if (get instanceof Statements.Events) {
        action = "define";
      } else if (get instanceof Statements.RaiseEvent) {
        action = "raise";
      } else {
        continue;
      }

      // the name, as the keyword is shared by all the events of a chained statement
      const token = statement.findDirectExpression(Expressions.EventName)?.getFirstToken();
      if (token !== undefined) {
        const message = `Do not ${action} event ${token.getStr()}, call a method of an interface instead`;
        issues.push(Issue.atToken(file, token, message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

}
