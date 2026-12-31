"use client";

import { Send } from "lucide-react";

export function ContactForm() {
  return (
    <form className="contact-form ruled" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const body = [data.get("message"), "", data.get("name"), data.get("email")].join("\n");
      window.location.href = "mailto:support@unscrib.com?subject=" +
        encodeURIComponent("Unscrib — " + data.get("topic")) + "&body=" + encodeURIComponent(body);
    }}>
      <fieldset>
        <legend>What can we help with?</legend>
        <div className="topics">
          {["Product question", "CSV import", "Smartlead", "Billing"].map((topic, i) => (
            <label key={topic}>
              <input type="radio" className="sr-only" name="topic" value={topic} defaultChecked={i === 0}/>
              {topic}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="contact-fields">
        <label>Your name<input required name="name" autoComplete="name" placeholder="Your name" maxLength={80}/></label>
        <label>Email address<input required type="email" name="email" autoComplete="email" placeholder="you@company.com" maxLength={160}/></label>
      </div>
      <label>Message<textarea required name="message" placeholder="Tell us how we can help with your campaign…" maxLength={1000}/></label>
      <div className="contact-action">
        <span>Review and send in your email app.</span>
        <button className="blue-button" type="submit">Open email <Send size={15}/></button>
      </div>
    </form>
  );
}
