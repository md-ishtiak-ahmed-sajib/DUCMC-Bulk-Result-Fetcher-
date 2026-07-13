# DUCMC Bulk Result Fetcher 📋

This is a Tampermonkey script designed to completely automate the process of fetching and downloading academic results from the DUCMC portal for a batch of students. 

By following this guide, the script will automatically:
1. Fill in the student registration number.
2. Select the correct Program, Session, and Exam.
3. Submit the form.
4. Silently save the result as a PDF without any popups (named exactly as the registration number).
5. Automatically move to the next student until the batch is finished!

---

## 🛠️ Step 1: Install the Script

1. Install the **Tampermonkey** extension for your browser (Google Chrome is required for the silent PDF printing).
2. Click the Tampermonkey icon > **Create a new script...**
3. Clear out the default code, and copy-paste the entire code from `DUCMC_Bulk_Result_Fetcher.user.js` into the editor.
4. Go to **File** > **Save** (or press Ctrl + S).

## ⚙️ Step 2: Configure the Script for Your Batch

Before running the script, you need to tell it *who* to fetch and *what* exam to fetch. Open the script in Tampermonkey and look at the top of the code (Lines 20 to 37):

**1. Registration Numbers:**
Update the `REG_NUMBERS` list with the registration numbers of the students you want to fetch. Make sure each number is wrapped in quotes and separated by a comma.

**2. Form Values:**
You can just type the text exactly as it appears in the dropdowns on the website. The script is smart enough to find the right options!
```javascript
const PROGRAM_MATCH_TEXT = 'B.Sc. in Civil Engineering'; // Change to 'B.Sc. in EEE', etc.
const SESSION_MATCH_TEXT = '2022-2023';                  // Change to '2021-22', etc.
const EXAM_MATCH_TEXT    = 'B.Sc. in Civil Engineering 2nd year 2nd Semester Examination of 2024';
```
Save the script after making your changes.

---

## 🖨️ Step 3: Setup the Silent PDF Printer (One-time setup)

To make the script save the PDFs automatically without asking you where to save them every single time, we need a "Virtual Printer".

1. Download and install **[PDFCreator](https://www.pdfforge.org/pdfcreator)** (It is a free virtual printer for Windows).
2. Open PDFCreator and go to **Profiles**.
3. Under the **Save** tab, change the mode from Interactive to **Automatic**.
4. Set your **Target directory** (e.g., `C:\Users\YourName\Downloads\DUCMC Results`).
5. For the **Filename**, put `<Title>`. (The script automatically changes the webpage title to the student's Registration Number, so your files will be named perfectly, e.g. `2022754675.pdf`).
6. **IMPORTANT:** Scroll down and UNCHECK `Show preview` and UNCHECK `Show quick actions after the documents were converted`. (If you leave these checked, windows will keep popping up and interrupting the automation).
7. Click **Ok** to save the profile.
8. Go to your Windows Settings > Printers & scanners, and make sure **PDFCreator** is set as your **Default Printer** (and ensure "Let Windows manage my default printer" is turned OFF).

---

## 🚀 Step 4: Run the Automation!

Now for the magic. We need to launch Chrome in a special "Kiosk Printing" mode so it bypasses the print dialog.

1. **Fully close Google Chrome** (make sure no Chrome windows are open at all).
2. Press `Win + R` on your keyboard to open the Run window.
3. Paste exactly this command and hit Enter:
   ```cmd
   chrome.exe --kiosk-printing
   ```
4. Chrome will open. Navigate to the DUCMC result page: `https://ducmc.du.ac.bd/result.php`
5. The script will immediately wake up and start fetching the first student!

### Control Panel
You will see a dark floating panel in the bottom right corner showing the progress. 
* It will fetch the result, trigger the silent print, and wait 4 seconds.
* After 4 seconds, it will automatically click "Next Student" and repeat the process.
* **Need to pause?** Click the "Pause" button on the panel. The script will wait for you to click "Resume" before continuing.
* **Want to start over?** Click the "Reset" button to go back to Student #1.

Enjoy your completely hands-free result fetching! 🎉
