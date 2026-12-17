import plan from '../../assets/instructor/step1-lab-plan.webp';
import image from '../../assets/instructor/step2-modified-image.webp';
import scan from '../../assets/instructor/step3-validate-scan.webp';
import test from '../../assets/instructor/step4-test-env.webp';

export const BUILD_STEPS = [
  { title: 'Select lab plan', image: plan, text: 'Pick a subject and copy the plan. Change the software, versions and ports to fit your class.' },
  { title: 'Prepare your image', image, text: 'Build a Docker image from the plan and save it as a .tar file with docker save.' },
  { title: 'Upload and scan', image: scan, text: 'The image is checked for known vulnerabilities before anyone uses it.' },
  { title: 'Test your environment', image: test, text: 'See that the lab opens. The automatic test is not available yet.' },
];
