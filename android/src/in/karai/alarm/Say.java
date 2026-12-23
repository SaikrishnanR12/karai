package in.karai.alarm;

/** The app's words, in English and Tamil. */
final class Say {
  static String get(boolean ta, String key, Object... with) {
    String s;
    switch (key) {
      case "title": s = ta ? "%s: ஆபத்து எச்சரிக்கை" : "Alarm for %s"; break;
      case "boat": s = ta ? "படகு" : "the boat"; break;
      case "intro": s = ta ? "%s ஆபத்தில் இருந்தால், அல்லது நேரத்துக்குத் திரும்பாவிட்டால், சிவப்புத் திரை திறந்து முழு ஒலியில் சைரன் ஒலிக்கும். தொலைபேசி பூட்டியிருந்தாலும் Silent-இல் இருந்தாலும் ஒலிக்கும்." : "If %s is in danger, or is not back in time, this phone opens a red screen and sounds a siren at full volume. It does so even when it is locked or silent."; break;
      case "nolink": s = ta ? "கடலுக்குப் போகிறவர் அனுப்பிய குடும்ப இணைப்பைத் திறந்து, அங்கே “செயலியை இணை” என்பதை அழுத்துங்கள்." : "Open the family link that the person going to sea sent you, and press “Connect the app” there."; break;
      case "maker": s = ta ? "இந்தத் தொலைபேசியில் இன்னும் ஒரு படி: அமைப்புகளில் Autostart, “Show on Lock screen”, “Open windows while running in the background” ஆகியவற்றை இயக்குங்கள். Battery-ஐ “No restrictions” ஆக மாற்றுங்கள். இவற்றின் பெயர்கள் சற்று மாறலாம்." : "This make of phone stops apps to save battery. In its settings for Karai Alarm, turn on Autostart, “Show on Lock screen” and “Open windows while running in the background”, and set Battery to “No restrictions”. The names may differ a little."; break;
      case "makergo": s = ta ? "தொலைபேசி அமைப்புகளைத் திற" : "Open this phone's settings"; break;
      case "how": s = ta ? "அல்லது: குடும்ப இணைப்பை நகலெடுத்து (Copy), இங்கே அழுத்துங்கள்." : "Or: copy the family link, come back here, and press this."; break;
      case "paste": s = ta ? "நகலெடுத்த இணைப்பை ஒட்டு" : "Paste the link I copied"; break;
      case "bad": s = ta ? "இணைப்பு கிடைக்கவில்லை. முழு இணைப்பையும் நகலெடுத்து மீண்டும் முயலுங்கள்." : "No family link was copied. Copy the whole link and try again."; break;
      case "on": s = ta ? "எச்சரிக்கை இயங்குகிறது" : "The alarm is on"; break;
      case "wait": s = ta ? "இணைப்பு இல்லை. மீண்டும் முயல்கிறது…" : "No connection. Trying again…"; break;
      case "linked": s = ta ? "இணைப்பு உள்ளது. கேட்டுக்கொண்டிருக்கிறது." : "Connected and listening."; break;
      case "watch": s = ta ? "%s-க்குள் தகவல் இல்லையென்றால் ஒலிக்கும்." : "Sounds if there is no word by %s."; break;
      case "allow": s = ta ? "இவற்றை அனுமதியுங்கள்" : "Allow these so it can wake you"; break;
      case "p_note": s = ta ? "அறிவிப்புகள்" : "Notifications"; break;
      case "p_full": s = ta ? "முழுத்திரை எச்சரிக்கை" : "Full-screen alarm"; break;
      case "p_over": s = ta ? "மற்ற செயலிகளுக்கு மேல் திற" : "Open over other apps"; break;
      case "p_batt": s = ta ? "பேட்டரி சேமிப்பில் நிறுத்தாதே" : "Keep running on battery"; break;
      case "try": s = ta ? "எச்சரிக்கையைச் சோதி" : "Try the alarm on this phone"; break;
      case "stopall": s = ta ? "எச்சரிக்கையை அணை" : "Turn the alarm off"; break;
      case "sos": s = ta ? "SOS: %s" : "SOS from %s"; break;
      case "danger": s = ta ? "கடலில் ஆபத்தில் இருக்கிறார்கள். உதவி தேவை." : "They are in danger at sea and need help."; break;
      case "late": s = ta ? "%s திரும்பவில்லை" : "%s is not back"; break;
      case "lateline": s = ta ? "%s-க்குள் திரும்பியதாகச் சொல்லியிருக்க வேண்டும். எந்தத் தகவலும் இல்லை." : "They should have said they are back by %s. There has been no word."; break;
      case "offline": s = ta ? "இந்தத் தொலைபேசிக்கு இணைப்பு இல்லை. திரும்பியிருக்கலாம்: முதலில் அழையுங்கள்." : "This phone has no connection, so they may be back already. Call them first."; break;
      case "test": s = ta ? "இது சோதனை" : "This is a test"; break;
      case "fine": s = ta ? "யாருக்கும் ஆபத்து இல்லை." : "Nobody is in danger."; break;
      case "people": s = ta ? "படகில் %s பேர்" : "%s people on board"; break;
      case "seen": s = ta ? "பார்த்துவிட்டேன். சைரனை நிறுத்து" : "I have seen it. Stop the siren"; break;
      case "guard": s = ta ? "கடலோரக் காவல்படையை அழை  1554" : "Call the Coast Guard  1554"; break;
      case "where": s = ta ? "எங்கே தேட வேண்டும் என்று பார்" : "See where to look"; break;
      case "first": s = ta ? "முதலில் அவர்களை அழையுங்கள். பதில் இல்லையென்றால் காவல்படையை அழையுங்கள்." : "Call them first. If there is no answer, call the Coast Guard."; break;
      case "back": s = ta ? "%s நலம். எச்சரிக்கை முடிந்தது." : "%s is fine. The alarm is over."; break;
      default: s = key;
    }
    return with.length == 0 ? s : String.format(s, with);
  }
}
